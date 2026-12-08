import { adminDb, adminDefaultDb, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { getWhopApiBaseUrl } from '../../server/whop.js';
import { transferBookingToSeller } from '../../server/payouts.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId.trim() : '';
    if (!/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) {
      return res.status(400).json({ error: 'Invalid payment or booking reference.' });
    }
    const db = adminDb();
    const bookingRef = db.collection('bookings').doc(bookingId);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.clientId !== user.uid) return res.status(403).json({ error: 'Only the buyer can confirm this payment.' });
    if (booking.paymentStatus === 'paid' && booking.whopPaymentId === paymentId) {
      const payout = await transferBookingToSeller(bookingId);
      return res.status(200).json({ verified: true, payout });
    }
    if (booking.status !== 'delivered' || !booking.whopCheckoutId || booking.whopCheckoutId === 'pending_payment') {
      return res.status(409).json({ error: 'This booking is not ready for payment verification.' });
    }

    const apiKey = process.env.WHOP_API_KEY?.trim();
    const companyId = process.env.WHOP_COMPANY_ID?.trim();
    if (!apiKey || !companyId) return res.status(503).json({ error: 'Whop live verification is not configured.' });

    const response = await fetch(`${getWhopApiBaseUrl()}/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, 'Api-Version-Date': '2026-12-04' },
    });
    if (response.status === 404) return res.status(202).json({ verified: false, pending: true });
    if (!response.ok) return res.status(502).json({ error: 'Whop could not verify this payment yet.' });
    const payment = await response.json() as {
      id?: string; account_id?: string; checkout_configuration_id?: string | null;
      status?: string; substatus?: string; currency?: string;
      amount_charged?: { amount?: string | number; currency?: string };
      refunded_amount?: { amount?: string | number } | null; auto_refunded?: boolean;
    };
    const amountCents = Math.round(Math.abs(Number(payment.amount_charged?.amount)) * 100);
    const currency = String(payment.currency ?? payment.amount_charged?.currency ?? '').toLowerCase();
    if (payment.id !== paymentId || payment.account_id !== companyId ||
        payment.checkout_configuration_id !== booking.whopCheckoutId ||
        amountCents !== Number(booking.totalCents) || currency !== 'usd') {
      return res.status(400).json({ error: 'The Whop payment does not match this booking.' });
    }
    if (payment.status !== 'paid' || payment.substatus !== 'succeeded' ||
        payment.auto_refunded === true || Math.abs(Number(payment.refunded_amount?.amount ?? 0)) > 0) {
      return res.status(202).json({ verified: false, pending: true });
    }

    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(bookingRef);
      if (!fresh.exists) throw new Error('Booking disappeared during verification.');
      const current = fresh.data()!;
      if (current.clientId !== user.uid || current.whopCheckoutId !== booking.whopCheckoutId) {
        throw new Error('Booking changed during payment verification.');
      }
      if (current.paymentStatus !== 'paid') {
        tx.update(bookingRef, {
          paymentStatus: 'paid',
          whopPaymentId: paymentId,
          payoutStatus: 'pending',
          updatedAt: new Date(),
        });
      }
    });

    await adminDefaultDb().collection('storageBookings').doc(bookingId).set({
      clientId: String(booking.clientId),
      providerOwnerId: String(booking.providerOwnerId),
      paymentStatus: 'paid',
      updatedAt: new Date(),
    }, { merge: true });
    const payout = await transferBookingToSeller(bookingId);
    return res.status(200).json({ verified: true, paymentId, payout });
  } catch (error) {
    console.error('Whop payment verification failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Payment verification failed.' });
  }
}

import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { createWhopDeliveryCheckout, isWhopConfigured } from '../../server/whop.js';
import { calculateBookingPricing } from '../../src/utils/marketplace.js';
import { resolveActiveSellerPlan } from '../../shared/marketplace-ledger.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({ error: 'Invalid booking ID.' });
    if (!isWhopConfigured()) return res.status(503).json({ error: 'Whop checkout is not configured.' });

    const db = adminDb();
    const bookingRef = db.collection('bookings').doc(bookingId);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.clientId !== user.uid) return res.status(403).json({ error: 'Only the buyer can approve and pay for this booking.' });
    if (booking.status !== 'delivered' || booking.paymentStatus !== 'pending') {
      return res.status(409).json({ error: 'This booking is not awaiting buyer payment.' });
    }
    if (!booking.deliverablesExpireAt || booking.deliverablesExpireAt.toDate().getTime() <= Date.now()) {
      return res.status(410).json({ error: 'The delivery files have expired. Ask the seller to submit the work again.' });
    }
    const deliverables = await bookingRef.collection('deliverables').where('expiresAt', '>', new Date()).limit(1).get();
    if (deliverables.empty) return res.status(409).json({ error: 'No active delivery files were found.' });

    if (booking.whopCheckoutId && booking.whopCheckoutId !== 'pending_payment' && booking.whopCheckoutUrl) {
      return res.status(200).json({ checkoutUrl: booking.whopCheckoutUrl });
    }

    // Rebuild the ledger from server-owned seller and subscription records.
    // Never trust the buyer's/client's submitted platformFeeCents or totalCents.
    const providerSnap = await db.collection('providers').doc(String(booking.providerId)).get();
    if (!providerSnap.exists) return res.status(409).json({ error: 'The seller profile is no longer available.' });
    const provider = providerSnap.data()!;
    if (provider.ownerId !== booking.providerOwnerId || !Number.isFinite(Number(provider.hourlyRate))) {
      return res.status(409).json({ error: 'The seller profile does not match this booking.' });
    }
    const sellerUserSnap = await db.collection('users').doc(String(booking.providerOwnerId)).get();
    if (!sellerUserSnap.exists || sellerUserSnap.data()?.role !== 'seller') {
      return res.status(403).json({ error: 'Only a verified seller can receive booking payments.' });
    }
    const subscriptionSnap = await db.collection('subscriptions').doc(String(booking.providerOwnerId)).get();
    const sellerPlanId = resolveActiveSellerPlan(subscriptionSnap.exists ? subscriptionSnap.data() : null);
    const pricing = calculateBookingPricing(Number(provider.hourlyRate), Number(booking.durationHours), sellerPlanId);
    if (Number(booking.subtotalCents) !== pricing.subtotalCents) {
      return res.status(409).json({ error: 'The seller rate changed after this booking was requested. Please create a new booking.' });
    }

    const appUrl = process.env.APP_URL?.trim() || `https://${req.headers.host}`;
    const redirect = new URL(appUrl);
    redirect.searchParams.set('booking_id', bookingId);
    const session = await createWhopDeliveryCheckout({
      bookingId,
      clientId: user.uid,
      providerId: String(booking.providerId),
      providerName: String(booking.providerName),
      totalCents: pricing.totalCents,
      redirectUrl: redirect.toString(),
    });
    await bookingRef.update({
      subtotalCents: pricing.subtotalCents,
      platformFeeCents: pricing.platformFeeCents,
      totalCents: pricing.totalCents,
      sellerPlanId,
      feeRatePercent: pricing.feeRatePercent,
      whopCheckoutId: session.checkoutId,
      whopCheckoutUrl: session.checkoutUrl,
      payoutStatus: 'pending',
      updatedAt: new Date(),
    });
    return res.status(201).json({ checkoutUrl: session.checkoutUrl, checkoutId: session.checkoutId });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error('Booking checkout creation failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to create checkout.' });
  }
}

import { calculateSellerNetCents } from '../shared/marketplace-ledger.js';
import { adminDb } from './firebase-admin.js';
import { getWhopApiBaseUrl } from './whop.js';

type PayoutResult = { status: 'paid' | 'not_ready' | 'processing' | 'failed'; transferId?: string; reason?: string };

// A worker may terminate after claiming a payout but before recording the result.
// Permit recovery after a short lease. Whop's idempotence key below ensures that
// a retry cannot create a second transfer for the same booking.
const PROCESSING_LEASE_MS = 5 * 60 * 1000;

export async function transferBookingToSeller(bookingId: string): Promise<PayoutResult> {
  const db = adminDb();
  const bookingRef = db.collection('bookings').doc(bookingId);
  let booking: Record<string, any> | undefined;

  const claim = await db.runTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    if (!snap.exists) throw new Error('Booking not found.');
    booking = snap.data();
    if (booking?.paymentStatus !== 'paid') throw new Error('Buyer payment is not verified.');
    if (booking?.payoutStatus === 'paid') return 'paid';

    const processingAt = booking?.payoutProcessingAt instanceof Date
      ? booking.payoutProcessingAt.getTime()
      : typeof booking?.payoutProcessingAt?.toMillis === 'function'
        ? booking.payoutProcessingAt.toMillis()
        : 0;
    const leaseIsActive = booking?.payoutStatus === 'processing' &&
      processingAt > 0 && Date.now() - processingAt < PROCESSING_LEASE_MS;
    if (leaseIsActive) return 'processing';

    tx.update(bookingRef, {
      payoutStatus: 'processing',
      payoutProcessingAt: new Date(),
      updatedAt: new Date(),
    });
    return 'claimed';
  });

  if (claim === 'paid') return { status: 'paid' };
  if (claim === 'processing') return { status: 'processing' };

  const apiKey = process.env.WHOP_API_KEY?.trim();
  const companyId = process.env.WHOP_COMPANY_ID?.trim();
  if (!apiKey || !companyId) {
    await bookingRef.update({ payoutStatus: 'failed', payoutProcessingAt: null, updatedAt: new Date() });
    return { status: 'failed', reason: 'Whop payout credentials are not configured.' };
  }

  try {
    const sellerUserSnap = await db.collection('users').doc(String(booking!.providerOwnerId)).get();
    const providerSnap = await db.collection('providers').doc(String(booking!.providerId)).get();
    const providerData = providerSnap.data();
    if (!sellerUserSnap.exists || sellerUserSnap.data()?.role !== 'seller' ||
        !providerSnap.exists || providerData?.ownerId !== String(booking!.providerOwnerId)) {
      await bookingRef.update({ payoutStatus: 'not_ready', payoutProcessingAt: null, updatedAt: new Date() });
      return { status: 'not_ready', reason: 'Only a valid seller account with a published professional profile can receive payouts.' };
    }
    const destinationId = String(providerData?.whopConnectedAccountId ?? '');
    if (!/^biz_[A-Za-z0-9_-]{3,}$/.test(destinationId)) {
      await bookingRef.update({ payoutStatus: 'not_ready', payoutProcessingAt: null, updatedAt: new Date() });
      await db.collection('notifications').doc(bookingId + '_payout_action_required').set({
        id: bookingId + '_payout_action_required', recipientId: String(booking!.providerOwnerId), bookingId,
        type: 'payout_action_required', title: 'Finish payout setup',
        message: 'Connect and verify your Whop seller account before Getrich1 can transfer this completed job payment.',
        read: false, createdAt: new Date(),
      });
      return { status: 'not_ready', reason: 'Seller has not connected a Whop payout account.' };
    }

    const ledgerRes = await fetch(
      `${getWhopApiBaseUrl()}/ledger_accounts/${encodeURIComponent(destinationId)}`,
      { headers: { Authorization: `Bearer ${apiKey}`, 'Api-Version-Date': '2026-12-04' } }
    );
    if (!ledgerRes.ok) throw new Error('Whop could not confirm the seller payout account.');
    const ledger = await ledgerRes.json() as {
      payout_account_details?: { latest_verification?: { status?: string } | null };
    };
    const kycStatus = String(ledger.payout_account_details?.latest_verification?.status ?? '').toLowerCase();
    if (!['approved', 'verified'].includes(kycStatus)) {
      await bookingRef.update({ payoutStatus: 'not_ready', payoutProcessingAt: null, updatedAt: new Date() });
      await db.collection('notifications').doc(bookingId + '_payout_action_required').set({
        id: bookingId + '_payout_action_required', recipientId: String(booking!.providerOwnerId), bookingId,
        type: 'payout_action_required', title: 'Finish payout verification',
        message: 'Complete Whop identity verification and add a payout method to receive your earnings.',
        read: false, createdAt: new Date(),
      });
      return { status: 'not_ready', reason: 'Seller must complete Whop identity verification and add a payout method.' };
    }

    const sellerNetCents = calculateSellerNetCents(
      Number(booking!.subtotalCents),
      Number(booking!.platformFeeCents ?? 0)
    );
    if (sellerNetCents <= 0) throw new Error('Seller net amount is zero; transfer was not created.');

    const transferRes = await fetch(`${getWhopApiBaseUrl()}/transfers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Api-Version-Date': '2026-12-04',
      },
      body: JSON.stringify({
        amount: sellerNetCents / 100,
        currency: 'usd',
        destination_id: destinationId,
        origin_id: companyId,
        idempotence_key: `getrich1-booking-${bookingId}`,
        notes: `Getrich1 booking ${bookingId.slice(0, 30)}`,
        metadata: { booking_id: bookingId, seller_user_id: String(booking!.providerOwnerId) },
      }),
    });
    const transferBody = await transferRes.json().catch(() => ({})) as { id?: string; error?: { message?: string } };
    if (!transferRes.ok || !transferBody.id) {
      throw new Error(transferBody.error?.message || 'Whop transfer was not confirmed.');
    }

    // A transfer creation response only gives us a transfer ID. Keep the
    // booking in processing until Whop sends transfer.completed with status=succeeded.
    await bookingRef.update({
      payoutStatus: 'processing',
      payoutProcessingAt: new Date(),
      payoutTransferId: transferBody.id,
      payoutAmountCents: sellerNetCents,
      updatedAt: new Date(),
    });
    await db.collection('notifications').doc(bookingId + '_payment_received').set({
      id: bookingId + '_payment_received', recipientId: String(booking!.clientId), bookingId,
      type: 'payment_received', title: 'Payment confirmed',
      message: 'Whop verified your payment. The seller transfer is processing.',
      read: false, createdAt: new Date(),
    });
    return { status: 'processing', transferId: transferBody.id };
  } catch (error) {
    await bookingRef.update({ payoutStatus: 'failed', payoutProcessingAt: null, updatedAt: new Date() });
    console.error('Getrich1 seller transfer failed:', error);
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Transfer failed.' };
  }
}

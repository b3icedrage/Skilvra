import { calculateSellerNetCents } from '../shared/marketplace-ledger.js';
import { adminDb } from './firebase-admin.js';
import { createSellerPayout, PayoutSubmissionUncertainError } from './nowpayments.js';

type PayoutResult = { status: 'paid' | 'not_ready' | 'processing' | 'failed' | 'unknown'; payoutId?: string; reason?: string };
const PROCESSING_LEASE_MS = 5 * 60 * 1000;

export async function transferBookingToSeller(bookingId: string): Promise<PayoutResult> {
  if (process.env.NOWPAYMENTS_PAYOUTS_ENABLED !== 'true') return { status: 'not_ready', reason: 'NOWPayments payouts are disabled until account setup and test payout are complete.' };
  if (!process.env.NOWPAYMENTS_EMAIL?.trim() || !process.env.NOWPAYMENTS_PASSWORD) return { status: 'not_ready', reason: 'NOWPayments payout account credentials are not configured.' };
  const db = adminDb();
  const bookingRef = db.collection('bookings').doc(bookingId);
  let booking: Record<string, any> | undefined;
  const claim = await db.runTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    if (!snap.exists) throw new Error('Booking not found.');
    booking = snap.data();
    if (booking?.paymentProvider !== 'nowpayments' || booking?.paymentStatus !== 'paid') throw new Error('Only a verified NOWPayments booking payment can fund a seller payout.');
    if (booking?.payoutStatus === 'paid') return 'paid';
    const started = booking?.payoutProcessingAt instanceof Date ? booking.payoutProcessingAt.getTime() : typeof booking?.payoutProcessingAt?.toMillis === 'function' ? booking.payoutProcessingAt.toMillis() : 0;
    if (booking?.payoutStatus === 'processing') return started && Date.now() - started < PROCESSING_LEASE_MS ? 'processing' : 'unknown';
    if (booking?.payoutStatus === 'unknown') return 'unknown';
    tx.update(bookingRef, { payoutStatus: 'processing', payoutProcessingAt: new Date(), payoutProvider: 'nowpayments', updatedAt: new Date() });
    return 'claimed';
  });
  if (claim === 'paid') return { status: 'paid' };
  if (claim === 'processing') return { status: 'processing' };
  if (claim === 'unknown') return { status: 'unknown', reason: 'Payout submission outcome is uncertain. Reconcile it in NOWPayments before retrying to avoid duplicate payment.' };

  try {
    const sellerId = String(booking!.providerOwnerId ?? '');
    const [sellerUser, providerSnap, payoutSettingsSnap] = await Promise.all([db.collection('users').doc(sellerId).get(), db.collection('providers').doc(String(booking!.providerId)).get(), db.collection('sellerPayoutSettings').doc(sellerId).get()]);
    const provider = providerSnap.data();
    if (!sellerUser.exists || sellerUser.data()?.role !== 'seller' || !providerSnap.exists || provider?.ownerId !== sellerId) {
      await bookingRef.update({ payoutStatus: 'not_ready', payoutProcessingAt: null, updatedAt: new Date() });
      return { status: 'not_ready', reason: 'Seller profile is not eligible for payouts.' };
    }
    const payoutSettings = payoutSettingsSnap.data();
    const address = String(payoutSettings?.walletAddress ?? '');
    const currency = String(payoutSettings?.payoutCurrency ?? '');
    const paidCurrency = String(booking!.nowPaymentsPayCurrency ?? '').toLowerCase();
    if (!address || !currency || currency.toLowerCase() !== paidCurrency) {
      await bookingRef.update({ payoutStatus: 'not_ready', payoutProcessingAt: null, updatedAt: new Date() });
      await db.collection('notifications').doc(bookingId + '_payout_action_required').set({ id: bookingId + '_payout_action_required', recipientId: sellerId, bookingId, type: 'payout_action_required', title: 'Add your crypto payout wallet', message: 'Save and validate a stablecoin wallet and network in your Provider Dashboard before receiving earnings.', read: false, createdAt: new Date() });
      return { status: 'not_ready', reason: 'Seller wallet is missing or does not match the stablecoin/network used for this booking.' };
    }
    const sellerNetCents = calculateSellerNetCents(Number(booking!.subtotalCents), Number(booking!.platformFeeCents ?? 0));
    if (sellerNetCents <= 0) throw new Error('Seller net amount is zero; payout was not created.');
    const appUrl = process.env.APP_URL?.trim();
    if (!appUrl) throw new Error('APP_URL must be configured for NOWPayments payout callbacks.');
    const result = await createSellerPayout({ address, currency, fiatAmountCents: sellerNetCents, bookingId, callbackUrl: `${appUrl.replace(/\/$/, '')}/api/nowpayments/webhook` });
    if (!result.id && !result.batchId) {
      await bookingRef.update({ payoutStatus: 'unknown', payoutProcessingAt: null, updatedAt: new Date() });
      return { status: 'unknown', reason: 'NOWPayments returned no payout identifier. Reconcile in the provider dashboard before retrying.' };
    }
    const paid = result.status === 'FINISHED';
    const rejected = result.status === 'REJECTED' || result.status === 'REJECTED_NOT_CHECKED';
    await bookingRef.update({ payoutStatus: paid ? 'paid' : rejected ? 'failed' : 'processing', payoutProcessingAt: paid || rejected ? null : new Date(), nowPaymentsPayoutId: result.id || result.batchId, nowPaymentsPayoutBatchId: result.batchId, payoutAmountCents: sellerNetCents, payoutCurrency: result.currency, payoutCryptoAmount: result.amount, payoutProvider: 'nowpayments', ...(paid ? { status: 'completed', payoutSettledAt: new Date() } : rejected ? { payoutFailedAt: new Date() } : {}), updatedAt: new Date() });
    return { status: paid ? 'paid' : rejected ? 'failed' : 'processing', payoutId: result.id || result.batchId };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payout submission failed.';
    const uncertain = error instanceof PayoutSubmissionUncertainError;
    await bookingRef.update({ payoutStatus: uncertain ? 'unknown' : 'failed', payoutProcessingAt: null, payoutFailureReason: message.slice(0, 240), updatedAt: new Date() });
    console.error('NOWPayments seller payout failed:', error);
    return { status: uncertain ? 'unknown' : 'failed', reason: message };
  }
}

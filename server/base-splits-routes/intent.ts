import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { calculateBookingPricing } from '../../src/utils/marketplace.js';
import { resolveActiveSellerPlan } from '../../shared/marketplace-ledger.js';

const BASE_CHAIN_ID = 8453;
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({ error: 'Invalid booking ID.' });

    const platformAddress = String(process.env.SKILVRA_PLATFORM_WALLET_ADDRESS ?? '').trim();
    if (!ADDRESS.test(platformAddress)) return res.status(503).json({ error: 'Base USDC checkout is not configured for this deployment.' });

    const db = adminDb();
    const bookingRef = db.collection('bookings').doc(bookingId);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.clientId !== user.uid) return res.status(403).json({ error: 'Only the buyer can pay for this booking.' });
    if (booking.status !== 'delivered' || booking.paymentStatus !== 'pending') return res.status(409).json({ error: 'This booking is not awaiting payment.' });
    if (!booking.deliverablesExpireAt || booking.deliverablesExpireAt.toDate().getTime() <= Date.now()) return res.status(410).json({ error: 'Delivery files expired. Ask the seller to submit the work again.' });
    const deliverables = await bookingRef.collection('deliverables').where('expiresAt', '>', new Date()).limit(1).get();
    if (deliverables.empty) return res.status(409).json({ error: 'No active delivery files were found.' });

    const providerSnap = await db.collection('providers').doc(String(booking.providerId)).get();
    if (!providerSnap.exists) return res.status(409).json({ error: 'Seller profile unavailable.' });
    const provider = providerSnap.data()!;
    if (provider.ownerId !== booking.providerOwnerId || !Number.isFinite(Number(provider.hourlyRate))) return res.status(409).json({ error: 'Seller profile does not match this booking.' });

    const sellerWalletSnap = await db.collection('users').doc(String(booking.providerOwnerId)).collection('walletConnections').doc('eip155').get();
    const sellerWallet = sellerWalletSnap.data();
    const sellerAddress = String(sellerWallet?.address ?? '').trim();
    const caipAddress = String(sellerWallet?.caipAddress ?? '');
    if (!ADDRESS.test(sellerAddress)) return res.status(409).json({ error: 'The seller must connect an EVM wallet before accepting Base USDC payments.' });
    if (caipAddress && !caipAddress.startsWith('eip155:8453:')) return res.status(409).json({ error: 'The seller wallet must be connected on Base. Ask the seller to reconnect while Base is selected.' });

    const subSnap = await db.collection('subscriptions').doc(String(booking.providerOwnerId)).get();
    const plan = resolveActiveSellerPlan(subSnap.exists ? subSnap.data() : null);
    const pricing = calculateBookingPricing(Number(provider.hourlyRate), Number(booking.durationHours), plan);
    if (Number(booking.subtotalCents) !== pricing.subtotalCents) return res.status(409).json({ error: 'Seller rate changed. Please create a new booking.' });

    const intentRef = db.collection('baseSplitIntents').doc(bookingId);
    const existing = await intentRef.get();
    if (existing.exists && existing.data()?.status === 'paid') return res.status(409).json({ error: 'This booking has already been paid.' });
    const intent = {
      bookingId, buyerUid: user.uid, sellerUid: String(booking.providerOwnerId),
      sellerAddress, platformAddress,
      chainId: BASE_CHAIN_ID, tokenAddress: BASE_USDC,
      amountCents: pricing.totalCents, platformFeeCents: pricing.platformFeeCents,
      sellerNetCents: pricing.sellerNetCents, feeRatePercent: pricing.feeRatePercent,
      amountUsdc: String(BigInt(pricing.totalCents) * 10_000n),
      status: String(existing.data()?.status ?? 'awaiting_wallet_transactions'), updatedAt: new Date(),
      createdAt: existing.data()?.createdAt ?? new Date(),
    };
    await intentRef.set(intent, { merge: true });
    return res.status(200).json({
      bookingId, chainId: BASE_CHAIN_ID, tokenAddress: BASE_USDC,
      sellerAddress, platformAddress,
      amountUsdc: intent.amountUsdc,
      amountCents: pricing.totalCents,
      platformFeeCents: pricing.platformFeeCents,
      sellerNetCents: pricing.sellerNetCents,
      feeRatePercent: pricing.feeRatePercent,
      sellerPercent: 100 - pricing.feeRatePercent,
      platformPercent: pricing.feeRatePercent,
      buyerAddress: String(existing.data()?.buyerAddress ?? ''),
      splitAddress: String(existing.data()?.splitAddress ?? ''),
      createTxHash: String(existing.data()?.createTxHash ?? ''),
      transferTxHash: String(existing.data()?.transferTxHash ?? ''),
      distributeTxHash: String(existing.data()?.distributeTxHash ?? ''),
    });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Base USDC payment intent failed:', error);
    return res.status(503).json({ error: 'Unable to prepare Base USDC checkout.' });
  }
}

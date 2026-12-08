import { Contract, JsonRpcProvider, getAddress, isAddress, keccak256, toUtf8Bytes } from 'ethers';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../firebase-admin.js';
import { calculateBookingPricing } from '../../src/utils/marketplace.js';
import { resolveActiveSellerPlan } from '../../shared/marketplace-ledger.js';

const TOKEN_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
const CHAIN_ID = 56;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({ error: 'Invalid booking ID.' });
    const contractAddress = process.env.BSC_MAINNET_PAYMENT_CONTRACT_ADDRESS?.trim();
    if (!contractAddress || !isAddress(contractAddress)) return res.status(503).json({ error: 'BSC crypto checkout is not enabled yet.' });
    const buyerWallet = getAddress(String(req.body?.buyerWallet ?? ''));
    if (!isAddress(buyerWallet)) return res.status(400).json({ error: 'Connect a valid buyer wallet first.' });

    const db = adminDb();
    const bookingRef = db.collection('bookings').doc(bookingId);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.clientId !== user.uid) return res.status(403).json({ error: 'Only the buyer can pay for this booking.' });
    if (booking.status !== 'delivered' || booking.paymentStatus !== 'pending') return res.status(409).json({ error: 'This booking is not awaiting buyer payment.' });
    const expiry = booking.deliverablesExpireAt?.toDate?.();
    if (!expiry || expiry.getTime() <= Date.now()) return res.status(410).json({ error: 'The delivery files have expired. Ask the seller to submit the work again.' });
    const deliverables = await bookingRef.collection('deliverables').where('expiresAt', '>', new Date()).limit(1).get();
    if (deliverables.empty) return res.status(409).json({ error: 'No active delivery files were found.' });

    const sellerId = String(booking.providerOwnerId ?? '');
    const providerSnap = await db.collection('providers').doc(String(booking.providerId)).get();
    if (!providerSnap.exists) return res.status(409).json({ error: 'Seller profile is unavailable.' });
    const provider = providerSnap.data()!;
    if (provider.ownerId !== sellerId || !provider.bscWalletAddress || !provider.bscWalletVerifiedAt || provider.bscWalletChainId !== CHAIN_ID) {
      return res.status(409).json({ error: 'The seller must verify a BNB Smart Chain wallet before receiving crypto payments.' });
    }
    const sellerWallet = getAddress(String(provider.bscWalletAddress));
    const sellerUser = await db.collection('users').doc(sellerId).get();
    if (!sellerUser.exists || sellerUser.data()?.role !== 'seller') return res.status(403).json({ error: 'Verified seller account required.' });
    const subscription = await db.collection('subscriptions').doc(sellerId).get();
    const planId = resolveActiveSellerPlan(subscription.exists ? subscription.data() : null);
    const pricing = calculateBookingPricing(Number(provider.hourlyRate), Number(booking.durationHours), planId);
    if (Number(booking.subtotalCents) !== pricing.subtotalCents) return res.status(409).json({ error: 'Booking amount no longer matches the seller rate.' });

    // USD cents map to 18-decimal BSC-USD at a 1:1 USD peg. This is an
    // explicit stablecoin-denominated quote; the checkout displays the amount before approval.
    const grossAmount = (BigInt(pricing.totalCents) * 10n ** 16n).toString();
    const feeBps = Math.round(pricing.feeRatePercent * 100);
    const rpc = new JsonRpcProvider(process.env.BSC_MAINNET_RPC_URL?.trim() || 'https://bsc-dataseed.bnbchain.org', CHAIN_ID);\n    const paymentContract = new Contract(contractAddress, ['function getSellerFeeBps(address seller) view returns (uint16)'], rpc);\n    const configuredFeeBps = Number(await paymentContract.getSellerFeeBps(sellerWallet));\n    if (configuredFeeBps !== feeBps) return res.status(409).json({ error: 'The on-chain seller fee is not synchronized with this seller plan. Checkout is paused until the contract fee is updated.' });
    const workId = keccak256(toUtf8Bytes(`skilvra:booking:${bookingId}`));
    const intentRef = db.collection('cryptoPaymentIntents').doc(bookingId);
    const existing = await intentRef.get();
    if (existing.exists && existing.data()?.status === 'pending') {
      const prior = existing.data()!;
      if (prior.buyerUid === user.uid && prior.buyerWallet === buyerWallet &&
          prior.sellerWallet === sellerWallet && prior.grossAmount === grossAmount &&
          prior.contractAddress?.toLowerCase() === contractAddress.toLowerCase()) {
        return res.status(200).json({
          bookingId, workId: prior.workId, buyerWallet: prior.buyerWallet,
          sellerWallet: prior.sellerWallet, grossAmount: prior.grossAmount,
          tokenAddress: prior.tokenAddress, contractAddress: prior.contractAddress,
          chainId: prior.chainId, feeBps: prior.feeBps,
          sellerNetAmount: prior.sellerNetAmount, platformFeeAmount: prior.platformFeeAmount,
          planId: prior.planId, expiresAt: prior.expiresAt, reused: true,
        });
      }
      return res.status(409).json({ error: 'A payment intent already exists for this booking. Refresh or contact support.' });
    }
    const publicPayload = {
      bookingId, workId, buyerWallet, sellerWallet, grossAmount,
      tokenAddress: TOKEN_ADDRESS, contractAddress: getAddress(contractAddress),
      chainId: CHAIN_ID, feeBps, sellerNetAmount: (BigInt(grossAmount) * BigInt(10000 - feeBps) / 10000n).toString(),
      platformFeeAmount: (BigInt(grossAmount) * BigInt(feeBps) / 10000n).toString(),
      planId, expiresAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    };
    await intentRef.set({
      ...publicPayload, buyerUid: user.uid, sellerUid: sellerId,
      status: 'pending', createdAt: new Date(), updatedAt: new Date(),
    });
    return res.status(201).json(publicPayload);
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Crypto payment intent creation failed:', error);
    return res.status(400).json({ error: 'Unable to create a crypto payment intent. Check the wallet address and try again.' });
  }
}

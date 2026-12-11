import { createPublicClient, decodeEventLog, http, parseAbiItem } from 'viem';
import { SplitsClient } from '@0xsplits/splits-sdk';
import { base } from 'viem/chains';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest, adminDefaultDb } from '../../server/firebase-admin.js';

const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;
const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');
const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const hashPattern = /^0x[a-fA-F0-9]{64}$/;
const publicClient = createPublicClient({ chain: base, transport: http('https://mainnet.base.org') });

function transfers(receipt: any): Array<{ from: string; to: string; value: bigint }> {
  return receipt.logs.flatMap((log: any) => {
    if (String(log.address).toLowerCase() !== BASE_USDC.toLowerCase()) return [];
    try {
      const decoded = decodeEventLog({ abi: [transferEvent], data: log.data, topics: log.topics });
      return [{ from: String(decoded.args.from).toLowerCase(), to: String(decoded.args.to).toLowerCase(), value: decoded.args.value as bigint }];
    } catch { return []; }
  });
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = String(req.body?.bookingId ?? '');
    const buyerAddress = String(req.body?.buyerAddress ?? '');
    const splitAddress = String(req.body?.splitAddress ?? '');
    const createTxHash = String(req.body?.createTxHash ?? '');
    const transferTxHash = String(req.body?.transferTxHash ?? '');
    const distributeTxHash = String(req.body?.distributeTxHash ?? '');
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId) || !addressPattern.test(buyerAddress) || !addressPattern.test(splitAddress) || !hashPattern.test(createTxHash) || !hashPattern.test(transferTxHash) || !hashPattern.test(distributeTxHash)) {
      return res.status(400).json({ error: 'Payment verification details are invalid.' });
    }
    const db = adminDb();
    const bookingRef = db.collection('bookings').doc(bookingId);
    const intentRef = db.collection('baseSplitIntents').doc(bookingId);
    const [bookingSnap, intentSnap] = await Promise.all([bookingRef.get(), intentRef.get()]);
    if (!bookingSnap.exists || !intentSnap.exists) return res.status(404).json({ error: 'Payment intent not found.' });
    const booking = bookingSnap.data()!, intent = intentSnap.data()!;
    if (booking.clientId !== user.uid || intent.buyerUid !== user.uid) return res.status(403).json({ error: 'Only the booking buyer can verify this payment.' });
    if (booking.paymentStatus === 'paid' || intent.status === 'paid') return res.status(200).json({ verified: true, alreadyPaid: true });
    if (intent.buyerAddress && String(intent.buyerAddress).toLowerCase() !== buyerAddress.toLowerCase()) return res.status(403).json({ error: 'Payment wallet does not match the saved checkout.' });
    if (String(intent.createTxHash ?? '') !== createTxHash || String(intent.transferTxHash ?? '') !== transferTxHash || String(intent.distributeTxHash ?? '') !== distributeTxHash) return res.status(409).json({ error: 'Payment transactions do not match the verified checkout progress.' });
    if (booking.status !== 'delivered' || booking.paymentStatus !== 'pending') return res.status(409).json({ error: 'Booking is no longer awaiting payment.' });
    if (String(intent.sellerAddress).toLowerCase() === String(intent.platformAddress).toLowerCase()) return res.status(409).json({ error: 'Seller and platform wallet addresses must be different.' });

    const buyer = buyerAddress.toLowerCase(), split = splitAddress.toLowerCase();
    const [createReceipt, transferReceipt, distributeReceipt, splitCode] = await Promise.all([
      publicClient.getTransactionReceipt({ hash: createTxHash as `0x${string}` }),
      publicClient.getTransactionReceipt({ hash: transferTxHash as `0x${string}` }),
      publicClient.getTransactionReceipt({ hash: distributeTxHash as `0x${string}` }),
      publicClient.getBytecode({ address: splitAddress as `0x${string}` }),
    ]);
    if (createReceipt.status !== 'success' || transferReceipt.status !== 'success' || distributeReceipt.status !== 'success' || !splitCode || splitCode === '0x') return res.status(409).json({ error: 'One or more Base transactions are not confirmed successfully.' });

    if (String(createReceipt.from).toLowerCase() !== buyer) return res.status(409).json({ error: 'The split was not created by the booking buyer.' });
    const splitsClient = new SplitsClient({ chainId: 8453, publicClient });
    const splitMetadataResult = await splitsClient.splitV2.getSplitMetadataViaProvider({ splitAddress, chainId: 8453 });
    const splitMetadata = splitMetadataResult.split as any;
    const recipients = Array.isArray(splitMetadata?.recipients) ? splitMetadata.recipients : [];
    const sellerRecipient = recipients.find((r: any) => String(r?.recipient?.address ?? '').toLowerCase() === String(intent.sellerAddress).toLowerCase());
    const platformRecipient = recipients.find((r: any) => String(r?.recipient?.address ?? '').toLowerCase() === String(intent.platformAddress).toLowerCase());
    const expectedPlatformPercent = Number(intent.feeRatePercent);
    const expectedSellerPercent = 100 - expectedPlatformPercent;
    if (splitMetadata?.type !== 'SplitV2' || splitMetadata?.distributeDirection !== 'push' ||
        String(splitMetadata?.controller?.address ?? '').toLowerCase() !== buyer ||
        Number(splitMetadata?.distributorFeePercent) !== 0 ||
        !sellerRecipient || Math.abs(Number(sellerRecipient.percentAllocation) - expectedSellerPercent) > 0.000001 ||
        (expectedPlatformPercent > 0 && (!platformRecipient || Math.abs(Number(platformRecipient.percentAllocation) - expectedPlatformPercent) > 0.000001))) {
      return res.status(409).json({ error: 'The on-chain split recipients or allocation do not match this booking.' });
    }

    const paymentAmount = BigInt(String(intent.amountUsdc));
    const paymentTransfers = transfers(transferReceipt);
    if (!paymentTransfers.some((t: { from: string; to: string; value: bigint }) => t.from === buyer && t.to === split && t.value === paymentAmount)) return res.status(409).json({ error: 'The USDC transfer does not match the buyer, split address, and booking amount.' });

    const sellerAmount = BigInt(intent.sellerNetCents) * 10_000n;
    const platformAmount = BigInt(intent.platformFeeCents) * 10_000n;
    const distributionTransfers = transfers(distributeReceipt);
    const sellerPaid = distributionTransfers.some((t: { from: string; to: string; value: bigint }) => t.from === split && t.to === String(intent.sellerAddress).toLowerCase() && t.value === sellerAmount);
    const platformPaid = platformAmount === 0n || distributionTransfers.some((t: { from: string; to: string; value: bigint }) => t.from === split && t.to === String(intent.platformAddress).toLowerCase() && t.value === platformAmount);
    if (!sellerPaid || !platformPaid) return res.status(409).json({ error: 'The distribution transaction did not pay both configured recipients the expected USDC amounts.' });

    await db.runTransaction(async tx => {
      const [freshBooking, freshIntent] = await Promise.all([tx.get(bookingRef), tx.get(intentRef)]);
      if (!freshBooking.exists || !freshIntent.exists) throw new Error('Booking or payment intent disappeared.');
      if (freshBooking.data()?.paymentStatus === 'paid' || freshIntent.data()?.status === 'paid') return;
      if (freshBooking.data()?.clientId !== user.uid || freshBooking.data()?.status !== 'delivered' || freshBooking.data()?.paymentStatus !== 'pending') throw new Error('Booking state changed during payment verification.');
      tx.update(bookingRef, {
        paymentStatus: 'paid', paymentProvider: 'base_usdc_0xsplits',
        baseSplitAddress: splitAddress, baseSplitCreateTxHash: createTxHash,
        baseUsdcTransferTxHash: transferTxHash, baseSplitDistributeTxHash: distributeTxHash,
        payoutStatus: 'paid', paidAt: new Date(), payoutSettledAt: new Date(), updatedAt: new Date(),
      });
      tx.update(intentRef, { status: 'paid', buyerAddress, splitAddress, createTxHash, transferTxHash, distributeTxHash, verifiedAt: new Date(), updatedAt: new Date() });
    });
    await adminDefaultDb().collection('storageBookings').doc(bookingId).set({
      clientId: String(booking.clientId), providerOwnerId: String(booking.providerOwnerId),
      paymentStatus: 'paid', updatedAt: new Date(),
    }, { merge: true });
    return res.status(200).json({ verified: true, paymentProvider: 'base_usdc_0xsplits' });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Base USDC payment verification failed:', error);
    return res.status(503).json({ error: 'Unable to verify Base USDC payment yet. Your transactions remain on-chain; contact support before retrying payment.' });
  }
}

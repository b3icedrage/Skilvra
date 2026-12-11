import { createPublicClient, decodeEventLog, http, parseAbiItem } from 'viem';
import { base } from 'viem/chains';
import { SplitsClient } from '@0xsplits/splits-sdk';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../server/firebase-admin.js';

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
    const stage = String(req.body?.stage ?? '');
    const buyerAddress = String(req.body?.buyerAddress ?? '');
    const splitAddress = String(req.body?.splitAddress ?? '');
    const txHash = String(req.body?.txHash ?? '');
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId) || !['split_created', 'usdc_transferred', 'distributed'].includes(stage) || !addressPattern.test(buyerAddress) || !addressPattern.test(splitAddress) || !hashPattern.test(txHash)) {
      return res.status(400).json({ error: 'Payment progress details are invalid.' });
    }
    const db = adminDb(), intentRef = db.collection('baseSplitIntents').doc(bookingId);
    const snap = await intentRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Payment intent not found.' });
    const intent = snap.data()!;
    const bookingSnap = await db.collection('bookings').doc(bookingId).get();
    if (!bookingSnap.exists || bookingSnap.data()?.clientId !== user.uid || bookingSnap.data()?.status !== 'delivered' || bookingSnap.data()?.paymentStatus !== 'pending') return res.status(409).json({ error: 'Booking is no longer awaiting payment.' });
    if (intent.buyerUid !== user.uid || intent.status === 'paid') return res.status(403).json({ error: 'This payment intent cannot be updated.' });
    if (intent.buyerAddress && String(intent.buyerAddress).toLowerCase() !== buyerAddress.toLowerCase()) return res.status(409).json({ error: 'Continue with the same buyer wallet that created this split.' });
    if (intent.splitAddress && String(intent.splitAddress).toLowerCase() !== splitAddress.toLowerCase()) return res.status(409).json({ error: 'This payment intent is already linked to a different split.' });

    const receipt = await publicClient.getTransactionReceipt({ hash: txHash as `0x${string}` });
    if (receipt.status !== 'success') return res.status(409).json({ error: 'The submitted transaction is not confirmed successfully.' });

    if (stage === 'split_created') {
      if (String(receipt.from).toLowerCase() !== buyerAddress.toLowerCase()) return res.status(409).json({ error: 'The split creation transaction does not belong to this buyer wallet.' });
      const code = await publicClient.getBytecode({ address: splitAddress as `0x${string}` });
      if (!code || code === '0x') return res.status(409).json({ error: 'The submitted split contract is not deployed on Base.' });
      const splits = new SplitsClient({ chainId: 8453, publicClient });
      const result = await splits.splitV2.getSplitMetadataViaProvider({ splitAddress, chainId: 8453 });
      const metadata = result.split as any;
      const recipients = Array.isArray(metadata?.recipients) ? metadata.recipients : [];
      const seller = recipients.find((r: any) => String(r?.recipient?.address ?? '').toLowerCase() === String(intent.sellerAddress).toLowerCase());
      const platform = recipients.find((r: any) => String(r?.recipient?.address ?? '').toLowerCase() === String(intent.platformAddress).toLowerCase());
      const fee = Number(intent.feeRatePercent), sellerPercent = 100 - fee;
      if (metadata?.type !== 'SplitV2' || metadata?.distributeDirection !== 'push' ||
          String(metadata?.controller?.address ?? '').toLowerCase() !== buyerAddress.toLowerCase() ||
          Number(metadata?.distributorFeePercent) !== 0 || !seller ||
          Math.abs(Number(seller.percentAllocation) - sellerPercent) > 0.000001 ||
          (fee > 0 && (!platform || Math.abs(Number(platform.percentAllocation) - fee) > 0.000001))) {
        return res.status(409).json({ error: 'The split recipients or allocation do not match this booking.' });
      }
      await intentRef.update({ buyerAddress, splitAddress, createTxHash: txHash, status: 'split_created', updatedAt: new Date() });
    } else {
      if (!intent.splitAddress || String(intent.splitAddress).toLowerCase() !== splitAddress.toLowerCase() || !intent.createTxHash) return res.status(409).json({ error: 'Create and confirm the payment split first.' });
      const buyer = buyerAddress.toLowerCase(), split = splitAddress.toLowerCase();
      if (stage === 'usdc_transferred') {
        const amount = BigInt(String(intent.amountUsdc));
        if (!transfers(receipt).some((t: { from: string; to: string; value: bigint }) => t.from === buyer && t.to === split && t.value === amount)) {
          return res.status(409).json({ error: 'The USDC transfer does not match the buyer, split and booking amount.' });
        }
        await intentRef.update({ buyerAddress, transferTxHash: txHash, status: 'usdc_transferred', updatedAt: new Date() });
      } else {
        if (!intent.transferTxHash) return res.status(409).json({ error: 'Transfer USDC into the split before distributing.' });
        const sellerAmount = BigInt(intent.sellerNetCents) * 10_000n;
        const platformAmount = BigInt(intent.platformFeeCents) * 10_000n;
        const sent = transfers(receipt);
        const sellerPaid = sent.some((t: { from: string; to: string; value: bigint }) => t.from === split && t.to === String(intent.sellerAddress).toLowerCase() && t.value === sellerAmount);
        const platformPaid = platformAmount === 0n || sent.some((t: { from: string; to: string; value: bigint }) => t.from === split && t.to === String(intent.platformAddress).toLowerCase() && t.value === platformAmount);
        if (!sellerPaid || !platformPaid) return res.status(409).json({ error: 'The distribution did not pay both recipients the expected amounts.' });
        await intentRef.update({ buyerAddress, distributeTxHash: txHash, status: 'distributed', updatedAt: new Date() });
      }
    }
    return res.status(200).json({ saved: true, stage });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Base USDC payment progress update failed:', error);
    return res.status(503).json({ error: 'Could not save payment progress. Do not send another payment; retry from the same booking.' });
  }
}

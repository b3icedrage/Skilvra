import { Interface, JsonRpcProvider, getAddress, isAddress } from 'ethers';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../firebase-admin.js';

const PAYMENT_ABI = [
  'event WorkPaid(bytes32 indexed workId,address indexed buyer,address indexed seller,uint256 grossAmount,uint256 sellerAmount,uint256 platformFee,uint16 feeBps)',
];
const CHAIN_ID = 56;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
    const txHash = String(req.body?.txHash ?? '');
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId) || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
      return res.status(400).json({ error: 'A valid booking ID and transaction hash are required.' });
    }
    const contractAddress = process.env.BSC_MAINNET_PAYMENT_CONTRACT_ADDRESS?.trim();
    const rpcUrl = process.env.BSC_MAINNET_RPC_URL?.trim() || 'https://bsc-dataseed.bnbchain.org';
    if (!contractAddress || !isAddress(contractAddress)) return res.status(503).json({ error: 'BSC crypto checkout is not enabled yet.' });
    const provider = new JsonRpcProvider(rpcUrl, CHAIN_ID);
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) return res.status(202).json({ pending: true, message: 'Transaction is not confirmed yet. Check again shortly.' });
    if (receipt.status !== 1 || receipt.to?.toLowerCase() !== contractAddress.toLowerCase()) {
      return res.status(400).json({ error: 'Transaction failed or was not sent to the Skilvra payment contract.' });
    }
    const confirmations = await provider.getBlockNumber() - receipt.blockNumber + 1;
    if (confirmations < 3) return res.status(202).json({ pending: true, confirmations, message: 'Waiting for BNB Smart Chain confirmations.' });

    const db = adminDb();
    const intentRef = db.collection('cryptoPaymentIntents').doc(bookingId);
    const intentSnap = await intentRef.get();
    if (!intentSnap.exists) return res.status(404).json({ error: 'Payment intent not found.' });
    const intent = intentSnap.data()!;
    if (intent.buyerUid !== user.uid) return res.status(403).json({ error: 'This payment intent belongs to another buyer.' });
    if (intent.status === 'paid') {
      if (intent.txHash === txHash) return res.status(200).json({ paid: true, alreadyVerified: true });
      return res.status(409).json({ error: 'This booking has already been paid.' });
    }
    if (intent.status !== 'pending' || intent.expiresAt?.toDate?.()?.getTime() <= Date.now()) {
      return res.status(410).json({ error: 'Payment intent expired. Create a new checkout.' });
    }

    const iface = new Interface(PAYMENT_ABI);
    const logs = receipt.logs.filter((log) => log.address.toLowerCase() === contractAddress.toLowerCase());
    const matches = logs.map((log) => { try { return iface.parseLog(log); } catch { return null; } })
      .filter((event) => event?.name === 'WorkPaid');
    const event = matches.find((item) => item &&
      String(item.args.workId).toLowerCase() === String(intent.workId).toLowerCase() &&
      getAddress(item.args.buyer) === getAddress(intent.buyerWallet) &&
      getAddress(item.args.seller) === getAddress(intent.sellerWallet) &&
      item.args.grossAmount.toString() === String(intent.grossAmount) &&
      item.args.feeBps.toString() === String(intent.feeBps) &&
      item.args.sellerAmount.toString() === String(intent.sellerNetAmount) &&
      item.args.platformFee.toString() === String(intent.platformFeeAmount));
    if (!event) return res.status(400).json({ error: 'No matching Skilvra payment event was found for this booking.' });

    const bookingRef = db.collection('bookings').doc(bookingId);
    await db.runTransaction(async (transaction) => {
      const [freshIntent, freshBooking] = await Promise.all([transaction.get(intentRef), transaction.get(bookingRef)]);
      if (!freshIntent.exists || !freshBooking.exists) throw new Error('PAYMENT_RECORD_MISSING');
      const current = freshIntent.data()!;
      const booking = freshBooking.data()!;
      if (current.status === 'paid' && current.txHash === txHash) return;
      if (current.status !== 'pending' || booking.clientId !== user.uid ||
          booking.status !== 'delivered' || booking.paymentStatus !== 'pending') throw new Error('BOOKING_STATE_CHANGED');
      transaction.update(intentRef, { status: 'paid', txHash, verifiedAt: new Date(), blockNumber: receipt.blockNumber, updatedAt: new Date() });
      transaction.update(bookingRef, {
        paymentStatus: 'paid', payoutStatus: 'paid', cryptoPaymentTxHash: txHash,
        cryptoPaymentNetwork: 'bsc', cryptoPaymentToken: 'BSC-USD',
        cryptoPaymentVerifiedAt: new Date(), updatedAt: new Date(),
      });
      transaction.create(db.collection('cryptoPaymentTransactions').doc(txHash), {
        bookingId, buyerUid: user.uid, txHash, chainId: CHAIN_ID,
        contractAddress, blockNumber: receipt.blockNumber, createdAt: new Date(),
      });
    });
    return res.status(200).json({ paid: true, txHash, confirmations });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    if (error instanceof Error && error.message === 'BOOKING_STATE_CHANGED') return res.status(409).json({ error: 'Booking state changed before payment verification completed.' });
    if (error instanceof Error && error.message === 'PAYMENT_RECORD_MISSING') return res.status(404).json({ error: 'Payment record not found.' });
    console.error('Crypto payment verification failed:', error);
    return res.status(503).json({ error: 'Unable to verify the transaction right now.' });
  }
}

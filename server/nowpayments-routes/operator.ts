import { adminDb } from '../firebase-admin.js';

function authorized(req: any) {
  const expected = process.env.SKILVRA_OPERATOR_KEY?.trim();
  const supplied = String(req.headers['x-skilvra-operator-key'] ?? '');
  return Boolean(expected && supplied && supplied.length === expected.length &&
    Buffer.from(supplied).equals(Buffer.from(expected)));
}

export default async function handler(req: any, res: any) {
  if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method === 'GET') {
    try {
      const snapshot = await adminDb().collection('creatorPayouts')
        .where('status', '==', 'ready_manual').limit(50).get();
      const items = snapshot.docs.map((doc) => {
        const value = doc.data();
        return {
          bookingId: doc.id,
          amount: Number.isSafeInteger(value.creatorNetCents) ? value.creatorNetCents / 100 : null,
          currency: value.currency ?? 'USD',
          walletAddress: value.walletAddress ?? null,
          network: value.payoutCurrency ?? null,
          createdAt: value.createdAt?.toDate?.()?.toISOString?.() ?? null,
          status: value.status,
        };
      });
      return res.status(200).json({ items, mode: 'browser_assisted', transfersEnabled: false });
    } catch (error) {
      console.error('Operator queue read failed:', error);
      return res.status(500).json({ error: 'Could not read payout queue.' });
    }
  }

  if (req.method === 'POST') {
    const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
    const reference = typeof req.body?.transactionReference === 'string'
      ? req.body.transactionReference.trim() : '';
    const confirmed = req.body?.humanConfirmed === true;
    if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId) || reference.length < 4 ||
        reference.length > 200 || !confirmed) {
      return res.status(400).json({
        error: 'A valid booking ID, confirmed payout reference, and humanConfirmed=true are required.',
      });
    }

    try {
      const db = adminDb();
      const payoutRef = db.collection('creatorPayouts').doc(bookingId);
      const bookingRef = db.collection('bookings').doc(bookingId);
      await db.runTransaction(async (tx) => {
        const payoutSnap = await tx.get(payoutRef);
        const bookingSnap = await tx.get(bookingRef);
        if (!payoutSnap.exists || !bookingSnap.exists) throw new Error('Payout or booking not found.');
        const payout = payoutSnap.data()!;
        if (payout.status === 'paid_manual') {
          if (payout.transactionReference !== reference) throw new Error('A different payout reference is already recorded.');
          return;
        }
        if (payout.status !== 'ready_manual' || !payout.walletAddress || !payout.payoutCurrency) {
          throw new Error('Payout is not ready or creator wallet details are missing.');
        }
        if (bookingSnap.data()?.paymentStatus !== 'paid') throw new Error('Buyer payment is not verified.');
        tx.update(payoutRef, {
          status: 'paid_manual', transactionReference: reference,
          settlementMethod: 'manual_nowpayments_dashboard',
          settledAt: new Date(), updatedAt: new Date(),
        });
        tx.update(bookingRef, {
          payoutStatus: 'paid', manualPayoutReference: reference,
          payoutSettlementMethod: 'manual_nowpayments_dashboard',
          payoutSettledAt: new Date(), updatedAt: new Date(),
        });
      });
      return res.status(200).json({ recorded: true, bookingId, transactionReference: reference });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Could not record payout.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}

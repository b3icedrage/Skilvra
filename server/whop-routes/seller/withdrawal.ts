import { adminDb, FirebaseRequestAuthError, verifySellerRequest } from '../../../server/firebase-admin.js';
import { validateWithdrawalRequest } from '../../../shared/marketplace-ledger.js';

const RESERVED_STATUSES = new Set(['requested', 'processing', 'paid']);

export default async function handler(req: any, res: any) {
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { user, providerData } = await verifySellerRequest(req);
    const companyId = String(providerData.whopConnectedAccountId ?? '');
    if (!companyId.startsWith('biz_')) return res.status(409).json({ error: 'Connect your Whop seller account first.' });

    const db = adminDb();
    const bookingsQuery = db.collection('bookings').where('providerOwnerId', '==', user.uid);
    const requestsQuery = db.collection('sellerWithdrawalRequests').where('sellerUserId', '==', user.uid);

    if (req.method === 'GET') {
      const [bookingSnap, requestSnap] = await Promise.all([bookingsQuery.get(), requestsQuery.get()]);
      const earnedCents = bookingSnap.docs.reduce((sum, item) => {
        const b = item.data();
        if (b.paymentStatus !== 'paid' || b.payoutStatus !== 'paid') return sum;
        const amount = Number(b.payoutAmountCents ?? (Number(b.subtotalCents) - Number(b.platformFeeCents ?? 0)));
        return sum + (Number.isSafeInteger(amount) && amount > 0 ? amount : 0);
      }, 0);
      const requests = requestSnap.docs.map((item) => ({ id: item.id, ...item.data() }));
      const reservedCents = requests.reduce((sum, item: any) =>
        sum + (RESERVED_STATUSES.has(String(item.status)) ? Number(item.amountCents ?? 0) : 0), 0);
      const history = requests.sort((a: any, b: any) =>
        Number(b.createdAt?.toMillis?.() ?? 0) - Number(a.createdAt?.toMillis?.() ?? 0)
      ).slice(0, 30).map((item: any) => ({
        id: item.id,
        amountCents: Number(item.amountCents ?? 0),
        status: String(item.status ?? 'requested'),
        createdAt: item.createdAt?.toDate?.()?.toISOString?.() ?? null,
      }));
      return res.status(200).json({
        earnedCents,
        reservedCents,
        availableCents: Math.max(0, earnedCents - reservedCents),
        history,
        currency: 'USD',
        note: 'Requests are recorded for review only. No money is moved by this endpoint.',
      });
    }

    const amountCents = Number(req.body?.amountCents);
    const requestRef = db.collection('sellerWithdrawalRequests').doc();
    const result = await db.runTransaction(async (tx) => {
      const [bookingSnap, requestSnap] = await Promise.all([tx.get(bookingsQuery), tx.get(requestsQuery)]);
      const earnedCents = bookingSnap.docs.reduce((sum, item) => {
        const b = item.data();
        if (b.paymentStatus !== 'paid' || b.payoutStatus !== 'paid') return sum;
        const amount = Number(b.payoutAmountCents ?? (Number(b.subtotalCents) - Number(b.platformFeeCents ?? 0)));
        return sum + (Number.isSafeInteger(amount) && amount > 0 ? amount : 0);
      }, 0);
      const reservedCents = requestSnap.docs.reduce((sum, item) => {
        const r = item.data();
        return sum + (RESERVED_STATUSES.has(String(r.status)) ? Number(r.amountCents ?? 0) : 0);
      }, 0);
      const availableCents = Math.max(0, earnedCents - reservedCents);
      const validation = validateWithdrawalRequest(availableCents, amountCents);
      if (!validation.valid) throw new Error(validation.reason || 'Withdrawal request is invalid.');
      const now = new Date();
      tx.create(requestRef, {
        sellerUserId: user.uid,
        sellerAccountId: companyId,
        amountCents,
        currency: 'USD',
        status: 'requested',
        fulfillment: 'manual_review_required',
        createdAt: now,
        updatedAt: now,
      });
      return { availableCents: availableCents - amountCents, requestId: requestRef.id };
    });
    return res.status(201).json({
      requestId: result.requestId,
      status: 'requested',
      availableCents: result.availableCents,
      message: 'Your request was recorded for review. No transfer or withdrawal has been initiated.',
    });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Could not process seller withdrawal request.';
    const status = /exceeds|greater than zero|invalid/i.test(message) ? 400 : 503;
    return res.status(status).json({ error: message });
  }
}

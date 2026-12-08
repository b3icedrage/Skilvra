import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../../server/firebase-admin.js';
import {
  createWhopSubscriptionCheckout,
  isWhopConfigured,
  type WhopCheckoutSession,
} from '../../../server/whop.js';
import type { WhopPlanId } from '../../../src/utils/marketplace.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const user = await verifyFirebaseRequest(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const planId: WhopPlanId = body.planId === 'pro' || body.planId === 'studio' || body.planId === 'starter' ? body.planId : 'starter';
    const userId = user.uid;
    const existingSub = await adminDb().collection('subscriptions').doc(userId).get();
    const existingData = existingSub.data();
    if (planId !== 'starter' && existingSub.exists &&
        existingData?.planId !== 'starter' &&
        (existingData?.status === 'active' || existingData?.status === 'paused')) {
      return res.status(409).json({ error: 'Cancel your current paid Whop membership before starting another plan, to avoid duplicate billing.' });
    }
    if (planId !== 'starter' && !isWhopConfigured()) {
      return res.status(503).json({ error: 'Whop setup is incomplete. Configure WHOP_API_KEY and WHOP_COMPANY_ID for this Vercel environment.' });
    }
    const appUrl = process.env.APP_URL?.trim() || `https://${req.headers.host}`;
    const session: WhopCheckoutSession = await createWhopSubscriptionCheckout({ planId, userId, redirectUrl: appUrl });
    if (planId !== 'starter' && !session.checkoutUrl) return res.status(502).json({ error: 'Whop did not return a hosted checkout URL.' });
    if (planId !== 'starter') {
      await adminDb().collection('subscriptionCheckouts').doc(session.checkoutId).create({
        checkoutId: session.checkoutId,
        userId,
        planId,
        amountCents: session.amountCents,
        status: 'pending',
        createdAt: new Date(),
      });
    }
    return res.status(201).json(session);
  } catch (err) {
    if (err instanceof FirebaseRequestAuthError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Whop subscription checkout failed:', err);
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to initialize subscription checkout' });
  }
}

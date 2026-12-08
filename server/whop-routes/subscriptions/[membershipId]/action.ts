import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../../../server/firebase-admin.js';
import { performWhopMembershipAction } from '../../../../server/whop.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const user = await verifyFirebaseRequest(req);
    const membershipId = typeof req.query.membershipId === 'string' ? req.query.membershipId.trim() : '';
    const action = req.body?.action;
    if (!membershipId || (action !== 'cancel' && action !== 'pause' && action !== 'resume')) return res.status(400).json({ error: 'Invalid membership action' });
    const subscription = await adminDb().collection('subscriptions').doc(user.uid).get();
    if (!subscription.exists || subscription.data()?.whopMembershipId !== membershipId) {
      return res.status(403).json({ error: 'This membership does not belong to your account.' });
    }
    const result = await performWhopMembershipAction(membershipId, action);
    const db = adminDb();
    const now = new Date();
    await db.collection('subscriptions').doc(user.uid).update({
      status: result.status,
      updatedAt: now,
    });
    const providerRef = db.collection('providers').doc(user.uid);
    const providerSnap = await providerRef.get();
    if (providerSnap.exists && providerSnap.data()?.ownerId === user.uid) {
      await providerRef.update({
        whopPlanTier: result.status === 'active' ? String(subscription.data()?.planId ?? 'starter') : 'starter',
        updatedAt: now,
      });
    }
    return res.status(200).json({ membershipId, status: result.status, syncedWithWhopApi: result.syncedWithWhopApi });
  } catch (err) {
    if (err instanceof FirebaseRequestAuthError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Whop membership action failed:', err);
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to update subscription' });
  }
}

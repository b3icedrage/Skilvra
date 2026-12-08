import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../../server/firebase-admin.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const user = await verifyFirebaseRequest(req);
    const db = adminDb();
    const userSnap = await db.collection('users').doc(user.uid).get();
    if (!userSnap.exists || userSnap.data()?.role !== 'seller') {
      return res.status(403).json({ error: 'Starter seller plan is available to seller accounts only.' });
    }
    const existingSub = await db.collection('subscriptions').doc(user.uid).get();
    const existingData = existingSub.data();
    if (existingSub.exists && existingData?.planId !== 'starter' &&
        (existingData?.status === 'active' || existingData?.status === 'paused')) {
      return res.status(409).json({ error: 'Cancel your existing paid Whop membership before switching to Starter, so you are not charged for two plans.' });
    }
    const now = new Date();
    const periodEnd = new Date('2099-12-31T23:59:59.000Z').toISOString();
    const subRef = db.collection('subscriptions').doc(user.uid);
    await subRef.set({
      userId: user.uid,
      planId: 'starter',
      whopMembershipId: `starter_${user.uid}`,
      whopCheckoutId: '',
      status: 'active',
      monthlyPriceCents: 0,
      currentPeriodEnd: periodEnd,
      createdAt: now,
      updatedAt: now,
    }, { merge: true });
    const providerRef = db.collection('providers').doc(user.uid);
    const providerSnap = await providerRef.get();
    if (providerSnap.exists && providerSnap.data()?.ownerId === user.uid) {
      await providerRef.update({ whopPlanTier: 'starter', updatedAt: now });
    }
    return res.status(200).json({ activated: true, planId: 'starter' });
  } catch (err) {
    if (err instanceof FirebaseRequestAuthError) return res.status(err.statusCode).json({ error: err.message });
    console.error('Starter plan activation failed:', err);
    return res.status(500).json({ error: 'Could not activate Starter plan.' });
  }
}

import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../../server/firebase-admin.js';
import { resolveActiveSellerPlan } from '../../../shared/marketplace-ledger.js';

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
      return res.status(403).json({ error: 'Seller account required.' });
    }
    const providerRef = db.collection('providers').doc(user.uid);
    const providerSnap = await providerRef.get();
    if (!providerSnap.exists || providerSnap.data()?.ownerId !== user.uid) {
      return res.status(404).json({ error: 'Create your professional profile first.' });
    }
    const subSnap = await db.collection('subscriptions').doc(user.uid).get();
    const planId = resolveActiveSellerPlan(subSnap.exists ? subSnap.data() : null);
    await providerRef.update({ whopPlanTier: planId, updatedAt: new Date() });
    return res.status(200).json({ synced: true, planId });
  } catch (err) {
    if (err instanceof FirebaseRequestAuthError) return res.status(err.statusCode).json({ error: err.message });
    console.error('Seller plan tier sync failed:', err);
    return res.status(500).json({ error: 'Could not sync seller plan tier.' });
  }
}

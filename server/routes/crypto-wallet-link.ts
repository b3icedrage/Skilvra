import { FirebaseRequestAuthError, verifyFirebaseRequest, adminDb } from '../firebase-admin.js';

function validWalletAddress(namespace: string, address: string): boolean {
  if (namespace === 'eip155') return /^0x[a-fA-F0-9]{40}$/.test(address);
  if (namespace === 'bip122') {
    const segwit = /^(bc1|tb1)[ac-hj-np-z02-9]{11,71}$/i.test(address);
    const base58 = /^[13mn2][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(address);
    return segwit || base58;
  }
  return false;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const namespace = String(req.body?.namespace ?? '');
    const address = String(req.body?.address ?? '').trim();
    const caipAddress = String(req.body?.caipAddress ?? '').trim();
    if (!validWalletAddress(namespace, address)) {
      return res.status(400).json({ error: 'The connected wallet returned an invalid address for this blockchain.' });
    }
    if (caipAddress.length > 220 || (caipAddress && !caipAddress.startsWith(namespace + ':'))) {
      return res.status(400).json({ error: 'The connected wallet network identifier is invalid.' });
    }
    await adminDb().collection('users').doc(user.uid).collection('walletConnections').doc(namespace).set({
      address,
      caipAddress,
      updatedAt: new Date(),
    }, { merge: true });
    return res.status(200).json({ saved: true, namespace, address, caipAddress });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Wallet account linking failed:', error);
    return res.status(503).json({ error: 'Unable to save the connected wallet right now.' });
  }
}

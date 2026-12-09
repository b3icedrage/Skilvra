import { randomBytes } from 'node:crypto';
import { getAddress, verifyMessage } from 'ethers';
import { FirebaseRequestAuthError, verifySellerRequest } from '../firebase-admin.js';

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { user, providerRef } = await verifySellerRequest(req);
    const action = req.body?.action;
    if (action === 'challenge') {
      let address: string;
      try { address = getAddress(String(req.body?.address ?? '')); }
      catch { return res.status(400).json({ error: 'Enter a valid EVM wallet address.' }); }
      const nonce = randomBytes(24).toString('hex');
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_TTL_MS);
      const message = [
        'Skilvra seller wallet verification',
        `User: ${user.uid}`,
        `Wallet: ${address}`,
        `Nonce: ${nonce}`,
        `Issued: ${issuedAt.toISOString()}`,
        `Expires: ${expiresAt.toISOString()}`,
        'This signature proves wallet control only. It does not authorize a payment.',
      ].join('\n');
      await providerRef.set({ bscWalletChallenge: { address, nonce, message, expiresAt } }, { merge: true });
      return res.status(200).json({ message, expiresAt: expiresAt.toISOString() });
    }
    if (action === 'verify') {
      const signature = String(req.body?.signature ?? '');
      if (!signature || signature.length > 500) return res.status(400).json({ error: 'A wallet signature is required.' });
      const snap = await providerRef.get();
      const challenge = snap.data()?.bscWalletChallenge;
      if (!challenge?.message || !challenge?.address || !challenge?.nonce || !challenge?.expiresAt) {
        return res.status(409).json({ error: 'Request a new wallet verification message.' });
      }
      const expiry = typeof challenge.expiresAt.toDate === 'function' ? challenge.expiresAt.toDate() : new Date(challenge.expiresAt);
      if (expiry.getTime() <= Date.now()) {
        await providerRef.set({ bscWalletChallenge: null }, { merge: true });
        return res.status(410).json({ error: 'Wallet verification expired. Request a new message.' });
      }
      let recovered: string;
      try { recovered = getAddress(verifyMessage(challenge.message, signature)); }
      catch { return res.status(400).json({ error: 'The wallet signature is invalid.' }); }
      if (recovered !== getAddress(challenge.address)) return res.status(403).json({ error: 'The signature does not match the requested wallet.' });
      await providerRef.set({
        bscWalletAddress: recovered,
        bscWalletVerifiedAt: new Date(),
        bscWalletChainId: 56,
        bscWalletChallenge: null,
        updatedAt: new Date(),
      }, { merge: true });
      return res.status(200).json({ verified: true, address: recovered, chainId: 56 });
    }
    return res.status(400).json({ error: 'Action must be challenge or verify.' });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('Seller wallet verification failed:', error);
    return res.status(503).json({ error: 'Unable to verify seller wallet right now.' });
  }
}

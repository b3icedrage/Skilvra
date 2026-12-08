import { WhopClient, WhopEnvironment } from '@whop/sdk';
import { FirebaseRequestAuthError, verifySellerRequest } from '../../../server/firebase-admin.js';
import { isWhopPayoutSandbox } from '../../../server/whop-payouts.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { providerRef, providerData } = await verifySellerRequest(req);
    const payoutSandbox = isWhopPayoutSandbox();
    const companyId = String(payoutSandbox ? providerData.whopSandboxConnectedAccountId ?? '' : providerData.whopConnectedAccountId ?? '');
    if (!companyId.startsWith('biz_')) return res.status(409).json({ error: 'No connected seller account.' });
    const apiKey = process.env.WHOP_PAYOUTS_API_KEY?.trim();
    if (!apiKey) return res.status(503).json({ error: 'Whop payout API key is not configured.' });
    const whop = new WhopClient({
      token: apiKey,
      environment: isWhopPayoutSandbox() ? WhopEnvironment.Sandbox : WhopEnvironment.Production,
    });
    const ledger = await whop.ledgerAccounts.retrieve({ id: companyId });
    const status = String(ledger.payout_account_details?.latest_verification?.status ?? 'not_started');
    const verified = ['approved', 'verified'].includes(status.toLowerCase());
    await providerRef.update({
      ...(payoutSandbox
        ? { whopSandboxKycStatus: status, whopSandboxPayoutReady: verified }
        : { whopKycStatus: status, whopPayoutReady: verified }),
      updatedAt: new Date(),
    });
    return res.status(200).json({ companyId, status, verified });
  } catch (error) {
    console.error('Whop seller status sync failed:', error);
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Could not read seller verification.' });
  }
}

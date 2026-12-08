import { WhopClient, WhopEnvironment } from '@whop/sdk';
import { FirebaseRequestAuthError, verifySellerRequest } from '../../../server/firebase-admin.js';
import { isWhopPayoutSandbox, isWhopPayoutLiveEnabled } from '../../../server/whop-payouts.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { providerData } = await verifySellerRequest(req);
    const payoutSandbox = isWhopPayoutSandbox();
    const companyId = String(payoutSandbox ? providerData.whopSandboxConnectedAccountId ?? '' : providerData.whopConnectedAccountId ?? '');
    if (!companyId.startsWith('biz_')) return res.status(409).json({ error: 'Connect a Whop seller account first.' });
    const apiKey = process.env.WHOP_PAYOUTS_API_KEY?.trim();
    if (!apiKey) return res.status(503).json({ error: 'Whop payout API key is not configured.' });
    const whop = new WhopClient({
      token: apiKey,
      environment: isWhopPayoutSandbox() ? WhopEnvironment.Sandbox : WhopEnvironment.Production,
    });
    const session = await whop.accessTokens.create({
      account_id: companyId,
      scoped_actions: [
        'company:balance:read',
        'payout:account:read',
        'payout:account:update',
        'payout:withdraw_funds',
        'payout:withdrawal:read',
        'payout:transfer:read',
        'payout:transfer:export',
        'payout:destination:read',
        'payout:create_destination',
        'payout:update_destination',
        'payout:delete_destination',
      ],
    });
    return res.status(200).json({
      token: session.token,
      companyId,
      environment: isWhopPayoutLiveEnabled() ? 'production' : 'sandbox',
    });
  } catch (error) {
    console.error('Whop seller token failed:', error);
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Could not create payout session.' });
  }
}

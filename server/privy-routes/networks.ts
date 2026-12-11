import { PRIVY_NETWORKS } from '../privy.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  return res.status(200).json({
    networks: PRIVY_NETWORKS.map(({ id, label, family, caip2, nativeAsset }) => ({
      id, label, family, caip2, nativeAsset,
      status: 'setup_required',
      supportedAssets: [],
    })),
    message: 'Network directory only. Payout transfers are not enabled.',
  });
}

import { getPrivyNetworkReadiness } from '../privy.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  return res.status(200).json({
    networks: getPrivyNetworkReadiness(),
    transfersEnabled: false,
    message: 'Network configuration and asset metadata only. No wallets are created and no transfers are submitted.',
  });
}

import { SUBSCRIPTION_PLANS } from '../../src/utils/marketplace.js';
import { isWhopLiveConfigured } from '../../server/whop.js';

export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  return res.status(200).json({
    mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
    plans: Object.values(SUBSCRIPTION_PLANS),
  });
}

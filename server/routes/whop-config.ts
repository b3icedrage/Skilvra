import { SUBSCRIPTION_PLANS } from '../../src/utils/marketplace.js';
import { isWhopLiveConfigured } from '../whop.js';

export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Public plan metadata is slow-changing; keep it briefly at the edge.
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({
    mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
    plans: Object.values(SUBSCRIPTION_PLANS),
  });
}

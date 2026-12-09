import { SUBSCRIPTION_PLANS } from '../../src/utils/marketplace.js';
import { isWhopLiveConfigured } from '../../server/whop.js';

export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  // Public plan metadata and sandbox/live mode change infrequently; keep the CDN
  // copy short-lived while allowing stale responses during a refresh.
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({
    mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
    plans: Object.values(SUBSCRIPTION_PLANS),
  });
}

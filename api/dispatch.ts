import type { IncomingMessage } from 'node:http';

type Handler = (req: any, res: any) => any;
type RouteLoader = () => Promise<{ default: Handler }>;

const routes: Record<string, RouteLoader> = {\n  'stripe/connect': () => import('../server/stripe-routes/connect.js'),\n  'stripe/booking-checkout': () => import('../server/stripe-routes/booking-checkout.js'),\n  'stripe/webhook': () => import('../server/stripe-routes/webhook.js'),
  'nowpayments/booking-checkout': () => import('../server/nowpayments-routes/booking-checkout.js'),
  'nowpayments/currencies': () => import('../server/nowpayments-routes/currencies.js'),
  'nowpayments/webhook': () => import('../server/nowpayments-routes/webhook.js'),
  'nowpayments/payout/retry': () => import('../server/nowpayments-routes/payout-retry.js'),
  'nowpayments/seller/wallet': () => import('../server/nowpayments-routes/seller-wallet.js'),
  'crypto/wallet-link': () => import('../server/routes/crypto-wallet-link.js'),
  'cron/nowpayments-payouts': () => import('../server/nowpayments-routes/payout-worker.js'),
  'bookings/confirm-deliverable-access': () => import('../server/routes/confirm-deliverable-access.js'),
  'bookings/download-deliverable': () => import('../server/routes/download-deliverable.js'),
  'bookings/prepare-upload': () => import('../server/routes/prepare-upload.js'),
  'bookings/register-deliverable': () => import('../server/routes/register-deliverable.js'),
  'cron/expire-deliverables': () => import('../server/routes/expire-deliverables.js'),
  'cron/weekly-seller-withdrawals': () => import('../server/routes/weekly-seller-withdrawals.js'),
  'service-page': () => import('../server/routes/service-page.js'),
  'sitemap': () => import('../server/routes/sitemap.js'),
  'whop/config': () => import('../server/routes/whop-config.js'),
  'whop/checkout': () => import('../server/whop-routes/checkout.js'),
  'whop/subscriptions/checkout': () => import('../server/whop-routes/subscriptions/checkout.js'),
  'whop/subscriptions/starter': () => import('../server/whop-routes/subscriptions/starter.js'),
  'whop/subscriptions/sync-provider': () => import('../server/whop-routes/subscriptions/sync-provider.js'),
  'whop/verify': () => import('../server/whop-routes/verify.js'),
  'whop/webhook': () => import('../server/whop-routes/webhook.js'),
};

async function parseJsonBody(req: IncomingMessage & { body?: unknown }): Promise<void> {
  if (req.body !== undefined) return;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) { req.body = {}; return; }
  try { req.body = JSON.parse(raw); }
  catch { throw new Error('Invalid JSON request body.'); }
}

// One Vercel function handles every API endpoint so the project stays within
// the Hobby plan's 12-function deployment limit. Webhooks retain raw bodies.
export const config = { api: { bodyParser: false } };

export default async function handler(req: any, res: any) {
  const pathname = typeof req.url === 'string' ? req.url.split('?')[0] : '';
  const routedPath = req.query?.path;
  const path = typeof routedPath === 'string'
    ? routedPath
    : Array.isArray(routedPath) ? routedPath.join('/') 
    : pathname.startsWith('/api/') ? pathname.slice('/api/'.length) : '';
  const parts = path.split('/').filter(Boolean).map((part: string) => decodeURIComponent(part));
  let key = parts.join('/');

  if (parts[0] === 'whop' && parts.length === 4 &&
      parts[1] === 'subscriptions' && parts[3] === 'action') {
    req.query = { ...req.query, membershipId: parts[2] };
    key = 'whop/subscriptions/action';
  }

  if (key === 'whop/subscriptions/action') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try { await parseJsonBody(req); }
    catch { return res.status(400).json({ error: 'Invalid JSON request body.' }); }
    const route = await import('../server/whop-routes/subscriptions/[membershipId]/action.js');
    return route.default(req, res);
  }

  const loader = routes[key];
  if (!loader) return res.status(404).json({ error: 'API route not found.' });

  if (key !== 'whop/webhook' && key !== 'nowpayments/webhook' && key !== 'stripe/webhook') {
    try { await parseJsonBody(req); }
    catch { return res.status(400).json({ error: 'Invalid JSON request body.' }); }
  }

  const route = await loader();
  return route.default(req, res);
}

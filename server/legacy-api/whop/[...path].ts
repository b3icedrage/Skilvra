import type { IncomingMessage, ServerResponse } from 'node:http';

type Handler = (req: any, res: any) => any;

const routes: Record<string, () => Promise<{ default: Handler }>> = {
  'booking-checkout': () => import('../../server/whop-routes/booking-checkout.js'),
  'checkout': () => import('../../server/whop-routes/checkout.js'),
  'config': () => import('../../server/whop-routes/config.js'),
  'payout/retry': () => import('../../server/whop-routes/payout/retry.js'),
  'seller/onboard': () => import('../../server/whop-routes/seller/onboard.js'),
  'seller/status': () => import('../../server/whop-routes/seller/status.js'),
  'seller/token': () => import('../../server/whop-routes/seller/token.js'),
  'seller/withdrawal': () => import('../../server/whop-routes/seller/withdrawal.js'),
  'subscriptions/checkout': () => import('../../server/whop-routes/subscriptions/checkout.js'),
  'subscriptions/starter': () => import('../../server/whop-routes/subscriptions/starter.js'),
  'subscriptions/sync-provider': () => import('../../server/whop-routes/subscriptions/sync-provider.js'),
  'verify': () => import('../../server/whop-routes/verify.js'),
  'webhook': () => import('../../server/whop-routes/webhook.js'),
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

export const config = { api: { bodyParser: false } };

export default async function handler(req: any, res: any) {
  // Vercel normally supplies catch-all segments in req.query.path.
  // Some runtime/proxy combinations leave that parameter empty, so fall back
  // to the actual URL path to avoid returning a false "API route not found".
  const queryParts = Array.isArray(req.query?.path)
    ? req.query.path.map(String)
    : typeof req.query?.path === 'string' ? req.query.path.split('/').filter(Boolean) : [];
  const pathname = typeof req.url === 'string' ? req.url.split('?')[0] : '';
  const urlParts = pathname.startsWith('/api/whop/')
    ? pathname.slice('/api/whop/'.length).split('/').filter(Boolean).map((part: string) => decodeURIComponent(part))
    : [];
  const parts = queryParts.length ? queryParts : urlParts;
  let key = parts.join('/');
  if (parts.length === 3 && parts[0] === 'subscriptions' && parts[2] === 'action') {
    req.query = { ...req.query, membershipId: parts[1] };
    key = 'subscriptions/action';
  }
  const loader = routes[key];
  if (key === 'subscriptions/action') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
      await parseJsonBody(req);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    const route = await import('../../server/whop-routes/subscriptions/[membershipId]/action.js');
    return route.default(req, res);
  }
  if (!loader) return res.status(404).json({ error: 'API route not found.' });
  if (key !== 'webhook') {
    try { await parseJsonBody(req); }
    catch { return res.status(400).json({ error: 'Invalid JSON request body.' }); }
  }
  const route = await loader();
  return route.default(req, res);
}

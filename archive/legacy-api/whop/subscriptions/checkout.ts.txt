import type { IncomingMessage, ServerResponse } from 'node:http';
import route from '../../../server/whop-routes/subscriptions/checkout.js';

export const config = { api: { bodyParser: false } };

async function parseJsonBody(req: IncomingMessage & { body?: unknown }) {
  if (req.body !== undefined) return;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) { req.body = {}; return; }
  try { req.body = JSON.parse(raw); }
  catch { throw new Error('Invalid JSON request body.'); }
}

export default async function handler(req: any, res: any) {
  if (req.method === 'POST') {
    try { await parseJsonBody(req); }
    catch { return res.status(400).json({ error: 'Invalid JSON request body.' }); }
  }
  return route(req, res);
}

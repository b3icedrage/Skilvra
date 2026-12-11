import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { adminDb } from '../firebase-admin.js';

function publicAddress(address: string) {
  const v = isIP(address);
  if (v === 4) {
    const p = address.split('.').map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)));
  }
  if (v === 6) {
    const s = address.toLowerCase();
    return !(s === '::' || s === '::1' || s.startsWith('fc') || s.startsWith('fd') ||
      s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb') || s.startsWith('::ffff:'));
  }
  return false;
}
async function check(urlText: string) {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  let url = new URL(urlText);
  try {
    for (let i = 0; i <= 3; i++) {
      const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('Private host blocked');
      const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
      if (!addresses.length || addresses.some((a) => !publicAddress(a.address))) throw new Error('Private or reserved host blocked');
      const response = await fetch(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'SkilvraMonitor/1.0' } });
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location || i === 3) throw new Error('Redirect limit exceeded');
        url = new URL(location, url); if (!['http:','https:'].includes(url.protocol)) throw new Error('Unsupported redirect');
        continue;
      }
      await response.body?.cancel();
      return { status: response.status >= 200 && response.status < 400 ? 'up' : 'down', statusCode: response.status, latencyMs: Date.now() - started, checkedAt, lastError: response.status >= 400 ? `HTTP ${response.status}` : null };
    }
    throw new Error('Redirect limit exceeded');
  } catch (error) {
    return { status: 'down', statusCode: null, latencyMs: Date.now() - started, checkedAt, lastError: error instanceof Error ? error.message.slice(0, 180) : 'Check failed' };
  }
}

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const snapshot = await adminDb().collectionGroup('monitoredSites').limit(200).get();
    let checked = 0, up = 0, down = 0, failed = 0;
    for (const doc of snapshot.docs) {
      try {
        const data = doc.data();
        if (!data.url || !doc.ref.parent.parent) continue;
        const result = await check(String(data.url));
        const failures = result.status === 'down' ? Number(data.consecutiveFailures ?? 0) + 1 : 0;
        await doc.ref.update({ ...result, consecutiveFailures: failures, updatedAt: new Date().toISOString() });
        checked++; if (result.status === 'up') up++; else down++;
      } catch (error) {
        failed++; console.error('Scheduled site check failed:', doc.id, error);
      }
    }
    return res.status(200).json({ checked, up, down, failed, note: 'Checks are scheduled once daily on the current zero-cost Vercel Hobby setup. Users can also run a manual check at any time.' });
  } catch (error) {
    console.error('Skilvra monitoring cron failed:', error);
    return res.status(500).json({ error: 'Scheduled monitoring failed.' });
  }
}

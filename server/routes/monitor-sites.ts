import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { adminDb, verifyFirebaseRequest, FirebaseRequestAuthError } from '../firebase-admin.js';\nimport type { DocumentData } from 'firebase-admin/firestore';

type CheckResult = { status: 'up' | 'down'; statusCode: number | null; latencyMs: number | null; checkedAt: string; error: string | null; sslExpiresAt?: string | null };

function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const p = address.split('.').map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)));
  }
  if (version === 6) {
    const value = address.toLowerCase();
    return !(value === '::' || value === '::1' || value.startsWith('fc') ||
      value.startsWith('fd') || value.startsWith('fe8') || value.startsWith('fe9') ||
      value.startsWith('fea') || value.startsWith('feb') || value.startsWith('::ffff:'));
  }
  return false;
}

async function assertPublicHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Local and private network addresses cannot be monitored.');
  }
  const literalVersion = isIP(host);
  const addresses = literalVersion ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => !isPublicAddress(entry.address))) {
    throw new Error('This website resolves to a private or reserved network address and cannot be monitored.');
  }
}

function normalizeTarget(input: unknown): URL {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Enter a valid website address.');
  const raw = input.trim();
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public HTTP and HTTPS website addresses are supported.');
  }
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Only standard website ports 80 and 443 are supported.');
  url.hash = '';
  return url;
}

async function checkUrl(start: URL): Promise<CheckResult> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  let current = start;
  try {
    for (let redirects = 0; redirects <= 3; redirects++) {
      await assertPublicHost(current.hostname);
      const response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': 'SkilvraMonitor/1.0 (+https://skilvra.vercel.app)' },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location) throw new Error('Website returned a redirect without a destination.');
        if (redirects === 3) throw new Error('Website exceeded the redirect limit.');
        current = new URL(location, current);
        if (!['http:', 'https:'].includes(current.protocol)) throw new Error('Website redirected to an unsupported protocol.');
        continue;
      }
      await response.body?.cancel();
      const status = response.status >= 200 && response.status < 400 ? 'up' : 'down';
      return { status, statusCode: response.status, latencyMs: Date.now() - started, checkedAt, error: status === 'down' ? `HTTP ${response.status}` : null };
    }
    throw new Error('Too many redirects.');
  } catch (error) {
    return { status: 'down', statusCode: null, latencyMs: Date.now() - started, checkedAt,
      error: error instanceof Error ? error.message.slice(0, 180) : 'Website check failed.' };
  }
}

function publicSite(id: string, data: DocumentData) {
  return {
    id, url: data.url, label: data.label, status: data.status ?? 'pending',
    statusCode: data.statusCode ?? null, latencyMs: data.latencyMs ?? null,
    checkedAt: data.checkedAt ?? null, lastError: data.lastError ?? null,
    consecutiveFailures: data.consecutiveFailures ?? 0,
    createdAt: data.createdAt ?? null,
  };
}

export default async function handler(req: any, res: any) {
  try {
    const user = await verifyFirebaseRequest(req);
    const db = adminDb();
    const sitesRef = db.collection('users').doc(user.uid).collection('monitoredSites');

    if (req.method === 'GET') {
      const snapshot = await sitesRef.orderBy('createdAt', 'desc').limit(100).get();
      return res.status(200).json({ sites: snapshot.docs.map((doc) => publicSite(doc.id, doc.data())) });
    }

    if (req.method === 'POST') {
      const body = req.body ?? {};
      if (body.action === 'check') {
        const siteId = String(body.siteId ?? '');
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(siteId)) return res.status(400).json({ error: 'Invalid website ID.' });
        const ref = sitesRef.doc(siteId);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Website not found.' });
        const data = snap.data()!;
        const result = await checkUrl(normalizeTarget(data.url));
        const failures = result.status === 'down' ? Number(data.consecutiveFailures ?? 0) + 1 : 0;
        await ref.update({ ...result, consecutiveFailures: failures, updatedAt: new Date().toISOString() });
        return res.status(200).json({ site: publicSite(ref.id, { ...data, ...result, consecutiveFailures: failures }) });
      }

      let target: URL;
      try { target = normalizeTarget(body.url); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid website address.' }); }
      try { await assertPublicHost(target.hostname); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Website address is not publicly reachable.' }); }

      const existing = await sitesRef.where('url', '==', target.origin).limit(1).get();
      if (!existing.empty) return res.status(409).json({ error: 'That website is already in your workspace.' });
      const now = new Date().toISOString();
      const ref = await sitesRef.add({
        ownerId: user.uid, url: target.origin, label: String(body.label ?? '').trim().slice(0, 80) || target.hostname,
        status: 'pending', createdAt: now, updatedAt: now, consecutiveFailures: 0,
      });
      const result = await checkUrl(target);
      const failures = result.status === 'down' ? 1 : 0;
      await ref.update({ ...result, consecutiveFailures: failures, updatedAt: new Date().toISOString() });
      const saved = await ref.get();
      return res.status(201).json({ site: publicSite(ref.id, saved.data()!) });
    }

    if (req.method === 'DELETE') {
      const siteId = String(req.body?.siteId ?? '');
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(siteId)) return res.status(400).json({ error: 'Invalid website ID.' });
      await sitesRef.doc(siteId).delete();
      return res.status(200).json({ deleted: true, siteId });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    const status = error instanceof FirebaseRequestAuthError ? error.statusCode : 500;
    console.error('Skilvra monitoring API error:', error);
    return res.status(status).json({ error: status === 500 ? 'Monitoring service is temporarily unavailable.' : error instanceof Error ? error.message : 'Request failed.' });
  }
}

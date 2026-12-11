import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import type { DocumentReference } from 'firebase-admin/firestore';

export type MonitorResult = {
  status: 'up' | 'down';
  statusCode: number | null;
  latencyMs: number | null;
  checkedAt: string;
  lastError: string | null;
  sslExpiresAt: string | null;
  sslDaysRemaining: number | null;
  sslError: string | null;
};

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const p = address.split('.').map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
      (p[0] === 192 && p[1] === 0) ||
      (p[0] === 192 && p[1] === 88 && p[2] === 99) ||
      (p[0] === 198 && p[1] === 51 && p[2] === 100) ||
      (p[0] === 203 && p[1] === 0 && p[2] === 113));
  }
  if (version === 6) {
    const value = address.toLowerCase();
    return !(value === '::' || value === '::1' || value.startsWith('fc') ||
      value.startsWith('fd') || value.startsWith('fe8') || value.startsWith('fe9') ||
      value.startsWith('fea') || value.startsWith('feb') || value.startsWith('::ffff:') || value.startsWith('ff') ||
      value.startsWith('2001:db8:') || value.startsWith('2001:10:'));
  }
  return false;
}

export function normalizeTarget(input: unknown): URL {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Enter a valid website address.');
  const raw = input.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) {
    throw new Error('Only public HTTP and HTTPS website addresses are supported.');
  }
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public HTTP and HTTPS website addresses are supported.');
  }
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Only standard website ports 80 and 443 are supported.');
  url.hash = '';
  return url;
}

export async function assertPublicHost(hostname: string): Promise<string[]> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Local and private network addresses cannot be monitored.');
  }
  const literalVersion = isIP(host);
  const addresses = literalVersion ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => !isPublicAddress(entry.address))) {
    throw new Error('This website resolves to a private or reserved network address and cannot be monitored.');
  }
  return addresses.map((entry) => entry.address);
}

function getCertificate(hostname: string, address: string): Promise<{ expiresAt: string | null; error: string | null }> {
  return new Promise((resolve) => {
    const socket = tlsConnect({
      host: address,
      port: 443,
      servername: isIP(hostname) ? undefined : hostname,
      rejectUnauthorized: false,
      timeout: 6000,
    });
    let settled = false;
    const finish = (value: { expiresAt: string | null; error: string | null }) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      const expiry = cert?.valid_to ? new Date(cert.valid_to) : null;
      if (!expiry || Number.isNaN(expiry.getTime())) return finish({ expiresAt: null, error: 'Certificate expiry could not be read.' });
      finish({
        expiresAt: expiry.toISOString(),
        error: socket.authorized ? null : String(socket.authorizationError || 'Certificate is not trusted').slice(0, 160),
      });
    });
    socket.once('timeout', () => finish({ expiresAt: null, error: 'TLS connection timed out.' }));
    socket.once('error', (error) => finish({ expiresAt: null, error: error.message.slice(0, 160) }));
  });
}

export async function checkWebsite(start: URL): Promise<MonitorResult> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  let current = start;
  let sslExpiresAt: string | null = null;
  let sslError: string | null = null;
  try {
    for (let redirects = 0; redirects <= 3; redirects++) {
      const addresses = await assertPublicHost(current.hostname);
      if (current.protocol === 'https:' && !sslExpiresAt) {
        const certificate = await getCertificate(current.hostname, addresses[0]);
        sslExpiresAt = certificate.expiresAt;
        sslError = certificate.error;
      }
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
      const expiryMs = sslExpiresAt ? new Date(sslExpiresAt).getTime() : null;
      return {
        status,
        statusCode: response.status,
        latencyMs: Date.now() - started,
        checkedAt,
        lastError: status === 'down' ? 'HTTP ' + response.status : null,
        sslExpiresAt,
        sslDaysRemaining: expiryMs === null ? null : Math.floor((expiryMs - Date.now()) / 86400000),
        sslError,
      };
    }
    throw new Error('Too many redirects.');
  } catch (error) {
    const expiryMs = sslExpiresAt ? new Date(sslExpiresAt).getTime() : null;
    return {
      status: 'down',
      statusCode: null,
      latencyMs: Date.now() - started,
      checkedAt,
      lastError: error instanceof Error ? error.message.slice(0, 180) : 'Website check failed.',
      sslExpiresAt,
      sslDaysRemaining: expiryMs === null ? null : Math.floor((expiryMs - Date.now()) / 86400000),
      sslError,
    };
  }
}

async function readLimitedBody(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      total += item.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Page is too large to scan safely.');
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(merged);
}

export async function scanInternalLinks(start: URL): Promise<{ scanned: number; broken: Array<{ url: string; status: number | null; error: string | null }> }> {
  let pageUrl = start;
  let page: Response | null = null;
  for (let redirects = 0; redirects <= 3; redirects++) {
    await assertPublicHost(pageUrl.hostname);
    page = await fetch(pageUrl, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'SkilvraMonitor/1.0' } });
    if (![301, 302, 303, 307, 308].includes(page.status)) break;
    const location = page.headers.get('location');
    await page.body?.cancel();
    if (!location || redirects === 3) throw new Error('Homepage redirect limit exceeded.');
    pageUrl = new URL(location, pageUrl);
    if (!['http:', 'https:'].includes(pageUrl.protocol)) throw new Error('Homepage redirected to an unsupported protocol.');
  }
  if (!page || !page.ok) {
    const status = page?.status ?? 0;
    await page?.body?.cancel();
    throw new Error('The website homepage returned HTTP ' + status + '.');
  }
  const html = await readLimitedBody(page, 1024 * 1024);
  const hrefs = Array.from(html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"'#]+)["'][^>]*>/gi))
    .map((match) => match[1].trim())
    .filter((href) => href && !/^(mailto:|tel:|javascript:|data:)/i.test(href));
  const targets = Array.from(new Set(hrefs.map((href) => {
    try { return new URL(href, pageUrl).href; } catch { return ''; }
  }).filter(Boolean))).filter((href) => {
    try {
      const target = new URL(href);
      return target.origin === pageUrl.origin && ['http:', 'https:'].includes(target.protocol);
    } catch { return false; }
  }).slice(0, 25);
  const broken: Array<{ url: string; status: number | null; error: string | null }> = [];
  for (let i = 0; i < targets.length; i += 4) {
    const batch = targets.slice(i, i + 4);
    const results = await Promise.all(batch.map(async (href) => {
      let target = new URL(href);
      try {
        for (let redirects = 0; redirects <= 3; redirects++) {
          await assertPublicHost(target.hostname);
          const response = await fetch(target, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'SkilvraMonitor/1.0' } });
          if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('location');
            await response.body?.cancel();
            if (!location || redirects === 3) return { url: href, status: response.status, error: 'Redirect limit exceeded.' };
            target = new URL(location, target);
            if (!['http:', 'https:'].includes(target.protocol)) return { url: href, status: response.status, error: 'Unsupported redirect protocol.' };
            continue;
          }
          const status = response.status;
          await response.body?.cancel();
          if (status >= 400) return { url: href, status, error: 'HTTP ' + status };
          return null;
        }
        return { url: href, status: null, error: 'Redirect limit exceeded.' };
      } catch (error) {
        return { url: href, status: null, error: error instanceof Error ? error.message.slice(0, 140) : 'Link check failed.' };
      }
    }));
    for (const result of results) if (result) broken.push(result);
  }
  return { scanned: targets.length, broken };
}

export async function sendMonitorEmail(to: string, subject: string, textBody: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.ALERT_FROM_EMAIL?.trim();
  if (!key || !from) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text: textBody }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const message = await response.text().catch(() => '');
    throw new Error('Email provider rejected the alert: HTTP ' + response.status + ' ' + message.slice(0, 160));
  }
  return true;
}

export async function createHealthReport(input: {
  siteLabel: string; url: string; status: string; latencyMs: number | null;
  sslDaysRemaining: number | null; brokenLinks: number; uptimePercent: number | null;
  recentFailures: number;
}): Promise<{ summary: string; recommendations: string[]; aiGenerated: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const fallback = {
    summary: input.status === 'down'
      ? input.siteLabel + ' is currently unavailable. Recent recorded failures: ' + input.recentFailures + '.'
      : input.siteLabel + ' is responding. Recorded uptime in the available history: ' + (input.uptimePercent === null ? 'not enough data' : input.uptimePercent + '%') + '.',
    recommendations: [
      input.sslDaysRemaining !== null && input.sslDaysRemaining <= 30 ? 'Renew the TLS certificate before it expires.' : 'Keep TLS certificate renewal on your maintenance calendar.',
      input.brokenLinks > 0 ? 'Review and repair the ' + input.brokenLinks + ' broken internal links found in the latest scan.' : 'Run a link scan after major content or navigation changes.',
      input.latencyMs !== null && input.latencyMs > 1500 ? 'Investigate slow server response time and backend dependencies.' : 'Continue tracking response time to spot performance regressions.',
    ],
    aiGenerated: false,
  };
  if (!apiKey) return fallback;
  try {
    const prompt = 'Write a concise website reliability report using only these measurements. Do not invent causes. Site: ' +
      JSON.stringify(input) + '. Return JSON with keys summary (string) and recommendations (array of 3 short strings).';
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return fallback;
    const payload = await response.json() as any;
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = JSON.parse(String(text || '{}'));
    if (typeof parsed.summary !== 'string' || !Array.isArray(parsed.recommendations)) return fallback;
    return { summary: parsed.summary.slice(0, 1200), recommendations: parsed.recommendations.filter((x: unknown) => typeof x === 'string').slice(0, 5).map((x: string) => x.slice(0, 240)), aiGenerated: true };
  } catch {
    return fallback;
  }
}


export async function appendCheckHistory(ref: DocumentReference, result: MonitorResult): Promise<void> {
  const history = ref.collection('history');
  await history.add({ ...result, recordedAt: result.checkedAt });
  const retained = await history.orderBy('recordedAt', 'desc').limit(101).get();
  if (retained.size > 100) {
    const batch = ref.firestore.batch();
    retained.docs.slice(100).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

export async function deleteMonitoredSite(ref: DocumentReference): Promise<void> {
  const history = await ref.collection('history').limit(100).get();
  const batch = ref.firestore.batch();
  history.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(ref);
  await batch.commit();
}


export async function maybeSendSslExpiryAlert(settings: any, previous: any, result: MonitorResult): Promise<string | null> {
  if (!settings?.enabled || !settings?.email || result.sslDaysRemaining === null || result.sslDaysRemaining > 30) return null;
  const lastSent = previous?.lastSslAlertAt ? Date.parse(String(previous.lastSslAlertAt)) : 0;
  if (Number.isFinite(lastSent) && Date.now() - lastSent < 7 * 86400000) return null;
  const days = result.sslDaysRemaining;
  const subject = 'SKILVRA SSL warning: ' + (previous.label || previous.url) + ' certificate';
  const message = 'The TLS certificate for ' + (previous.url || '') + ' ' +
    (days < 0 ? 'appears to have expired.' : 'expires in ' + days + ' day(s).') +
    ' Certificate expiry: ' + (result.sslExpiresAt || 'unknown') + '. Please renew it with your hosting or certificate provider.';
  try {
    return await sendMonitorEmail(String(settings.email), subject, message) ? new Date().toISOString() : null;
  } catch (error) {
    console.error('SKILVRA SSL alert delivery failed:', error);
    return null;
  }
}

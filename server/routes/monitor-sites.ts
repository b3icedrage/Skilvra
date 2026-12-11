import { adminDb, verifyFirebaseRequest, FirebaseRequestAuthError } from '../firebase-admin.js';
import type { DocumentData, DocumentReference } from 'firebase-admin/firestore';
import { appendCheckHistory, assertPublicHost, checkWebsite, deleteMonitoredSite, maybeSendSslExpiryAlert, normalizeTarget, scanInternalLinks, sendMonitorEmail, createHealthReport } from '../monitoring.js';

function publicSite(id: string, data: DocumentData) {
  return {
    id, url: data.url, label: data.label, status: data.status ?? 'pending',
    statusCode: data.statusCode ?? null, latencyMs: data.latencyMs ?? null,
    checkedAt: data.checkedAt ?? null, lastError: data.lastError ?? null,
    consecutiveFailures: data.consecutiveFailures ?? 0, createdAt: data.createdAt ?? null,
    sslExpiresAt: data.sslExpiresAt ?? null, sslDaysRemaining: data.sslDaysRemaining ?? null,
    sslError: data.sslError ?? null, brokenLinks: data.brokenLinks ?? null,
    linksScanned: data.linksScanned ?? null, linkScanAt: data.linkScanAt ?? null,
  };
}

function validSiteId(value: unknown): string | null {
  const id = String(value ?? '');
  return /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
}

async function notifyTransition(settings: DocumentData | undefined, site: DocumentData, previous: string, next: string) {
  if (!settings?.enabled || !settings?.email || !['up', 'down'].includes(previous) || previous === next) return;
  const subject = next === 'down' ? 'SKILVRA alert: ' + site.label + ' is down' : 'SKILVRA recovery: ' + site.label + ' is online';
  const message = next === 'down'
    ? site.label + ' (' + site.url + ') is currently unavailable. Last error: ' + (site.lastError || 'No HTTP response') + '. Checked at ' + site.checkedAt + '.'
    : site.label + ' (' + site.url + ') is responding again. Checked at ' + site.checkedAt + '.';
  try {
    await sendMonitorEmail(String(settings.email), subject, message);
  } catch (error) {
    console.error('SKILVRA email alert delivery failed:', error);
  }
}

async function saveCheck(ref: DocumentReference, previous: DocumentData, result: Awaited<ReturnType<typeof checkWebsite>>, settings?: DocumentData) {
  const failures = result.status === 'down' ? Number(previous.consecutiveFailures ?? 0) + 1 : 0;
  const checkedAt = new Date().toISOString();
  const updated: DocumentData = { ...result, consecutiveFailures: failures, lastManualCheckAt: checkedAt, updatedAt: checkedAt };
  const sslAlertAt = await maybeSendSslExpiryAlert(settings, previous, result);
  if (sslAlertAt) updated.lastSslAlertAt = sslAlertAt;
  await ref.update(updated);
  await appendCheckHistory(ref, result);
  await notifyTransition(settings, { ...previous, ...updated }, String(previous.status ?? 'pending'), result.status);
  return { ...previous, ...updated };
}

export default async function handler(req: any, res: any) {
  try {
    const user = await verifyFirebaseRequest(req);
    const db = adminDb();
    const userRef = db.collection('users').doc(user.uid);
    const sitesRef = userRef.collection('monitoredSites');
    const settingsRef = userRef.collection('monitorSettings').doc('alerts');

    if (req.method === 'GET') {
      const action = String(req.query?.action ?? '');
      if (action === 'history') {
        const siteId = validSiteId(req.query?.siteId);
        if (!siteId) return res.status(400).json({ error: 'Invalid website ID.' });
        const site = await sitesRef.doc(siteId).get();
        if (!site.exists) return res.status(404).json({ error: 'Website not found.' });
        const history = await sitesRef.doc(siteId).collection('history').orderBy('recordedAt', 'desc').limit(50).get();
        return res.status(200).json({ history: history.docs.map((doc) => ({ id: doc.id, ...doc.data() })) });
      }
      if (action === 'report') {
        const siteId = validSiteId(req.query?.siteId);
        if (!siteId) return res.status(400).json({ error: 'Invalid website ID.' });
        const ref = sitesRef.doc(siteId);
        const siteSnap = await ref.get();
        if (!siteSnap.exists) return res.status(404).json({ error: 'Website not found.' });
        const site = siteSnap.data()!;
        const historySnap = await ref.collection('history').orderBy('recordedAt', 'desc').limit(30).get();
        const history = historySnap.docs.map((doc) => doc.data());
        const valid = history.filter((item) => item.status === 'up' || item.status === 'down');
        const uptime = valid.length ? Math.round(valid.filter((item) => item.status === 'up').length / valid.length * 10000) / 100 : null;
        const report = await createHealthReport({
          siteLabel: String(site.label), url: String(site.url), status: String(site.status ?? 'pending'),
          latencyMs: typeof site.latencyMs === 'number' ? site.latencyMs : null,
          sslDaysRemaining: typeof site.sslDaysRemaining === 'number' ? site.sslDaysRemaining : null,
          brokenLinks: Number(site.brokenLinks ?? 0), uptimePercent: uptime,
          recentFailures: history.filter((item) => item.status === 'down').length,
        });
        return res.status(200).json({ site: publicSite(ref.id, site), historyPoints: valid.length, report, generatedAt: new Date().toISOString() });
      }
      const [snapshot, settingsSnap] = await Promise.all([
        sitesRef.orderBy('createdAt', 'desc').limit(100).get(),
        settingsRef.get(),
      ]);
      return res.status(200).json({
        sites: snapshot.docs.map((doc) => publicSite(doc.id, doc.data())),
        alerts: settingsSnap.exists ? settingsSnap.data() : { enabled: false, email: user.email ?? '' },
        capabilities: { ssl: true, internalLinkScan: true, history: true, aiReports: Boolean(process.env.GEMINI_API_KEY), emailAlerts: Boolean(process.env.RESEND_API_KEY && process.env.ALERT_FROM_EMAIL) },
      });
    }

    if (req.method === 'POST') {
      const body = req.body ?? {};
      if (body.action === 'alerts') {
        const enabled = body.enabled === true;
        const email = String(body.email ?? user.email ?? '').trim().toLowerCase();
        if (enabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid alert email address.' });
        const settings = { enabled, email, updatedAt: new Date().toISOString() };
        await settingsRef.set(settings, { merge: true });
        return res.status(200).json({ alerts: settings, deliveryConfigured: Boolean(process.env.RESEND_API_KEY && process.env.ALERT_FROM_EMAIL) });
      }

      if (body.action === 'check' || body.action === 'scan-links') {
        const siteId = validSiteId(body.siteId);
        if (!siteId) return res.status(400).json({ error: 'Invalid website ID.' });
        const ref = sitesRef.doc(siteId);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Website not found.' });
        const previous = snap.data()!;
        if (body.action === 'scan-links') {
          const lastScan = previous.linkScanAt ? Date.parse(String(previous.linkScanAt)) : 0;
          if (Number.isFinite(lastScan) && Date.now() - lastScan < 60000) return res.status(429).json({ error: 'Please wait one minute before scanning this website again.' });
          const result = await scanInternalLinks(normalizeTarget(previous.url));
          const update = { brokenLinks: result.broken.length, linksScanned: result.scanned, brokenLinkDetails: result.broken.slice(0, 25), linkScanAt: new Date().toISOString() };
          await ref.update(update);
          return res.status(200).json({ site: publicSite(ref.id, { ...previous, ...update }), scan: result });
        }
        const lastManualCheck = previous.lastManualCheckAt ? Date.parse(String(previous.lastManualCheckAt)) : 0;
        if (Number.isFinite(lastManualCheck) && Date.now() - lastManualCheck < 10000) return res.status(429).json({ error: 'Please wait a few seconds before checking this website again.' });
        const [result, settingsSnap] = await Promise.all([
          checkWebsite(normalizeTarget(previous.url)),
          settingsRef.get(),
        ]);
        const updated = await saveCheck(ref, previous, result, settingsSnap.exists ? settingsSnap.data() : undefined);
        return res.status(200).json({ site: publicSite(ref.id, updated) });
      }

      let target: URL;
      try { target = normalizeTarget(body.url); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid website address.' }); }
      try { await assertPublicHost(target.hostname); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Website address is not publicly reachable.' }); }
      const currentSites = await sitesRef.limit(100).get();
      if (currentSites.size >= 100) return res.status(400).json({ error: 'Your workspace has reached the 100-website limit.' });
      const existing = await sitesRef.where('url', '==', target.origin).limit(1).get();
      if (!existing.empty) return res.status(409).json({ error: 'That website is already in your workspace.' });
      const now = new Date().toISOString();
      const ref = await sitesRef.add({
        ownerId: user.uid, url: target.origin, label: String(body.label ?? '').trim().slice(0, 80) || target.hostname,
        status: 'pending', createdAt: now, updatedAt: now, consecutiveFailures: 0,
      });
      const result = await checkWebsite(target);
      const updated = await saveCheck(ref, { url: target.origin, label: String(body.label ?? '').trim() || target.hostname, status: 'pending', consecutiveFailures: 0 }, result);
      return res.status(201).json({ site: publicSite(ref.id, updated) });
    }

    if (req.method === 'DELETE') {
      const siteId = validSiteId(req.body?.siteId);
      if (!siteId) return res.status(400).json({ error: 'Invalid website ID.' });
      const ref = sitesRef.doc(siteId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Website not found.' });
      await deleteMonitoredSite(ref);
      return res.status(200).json({ deleted: true, siteId });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    const status = error instanceof FirebaseRequestAuthError ? error.statusCode : 500;
    console.error('SKILVRA monitoring API error:', error);
    return res.status(status).json({ error: status === 500 ? 'Monitoring service is temporarily unavailable.' : error instanceof Error ? error.message : 'Request failed.' });
  }
}

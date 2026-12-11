import { adminDb } from '../firebase-admin.js';
import { appendCheckHistory, checkWebsite, maybeSendSslExpiryAlert, normalizeTarget, sendMonitorEmail } from '../monitoring.js';

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.authorization !== 'Bearer ' + secret) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const snapshot = await adminDb().collectionGroup('monitoredSites').orderBy('checkedAt', 'asc').limit(24).get();
    let checked = 0, up = 0, down = 0, failed = 0, alertsSent = 0;
    for (let offset = 0; offset < snapshot.docs.length; offset += 8) {
      await Promise.all(snapshot.docs.slice(offset, offset + 8).map(async (doc) => {
      try {
        const data = doc.data();
        const userRef = doc.ref.parent.parent;
        if (!data.url || !userRef) return;
        const [result, settingsSnap] = await Promise.all([
          checkWebsite(normalizeTarget(String(data.url))),
          userRef.collection('monitorSettings').doc('alerts').get(),
        ]);
        const failures = result.status === 'down' ? Number(data.consecutiveFailures ?? 0) + 1 : 0;
        const updated: Record<string, unknown> = { ...result, consecutiveFailures: failures, updatedAt: new Date().toISOString() };
        const settings = settingsSnap.exists ? settingsSnap.data() : undefined;
        const sslAlertAt = await maybeSendSslExpiryAlert(settings, data, result);
        if (sslAlertAt) updated.lastSslAlertAt = sslAlertAt;
        await doc.ref.update(updated);
        await appendCheckHistory(doc.ref, result);
        checked++;
        if (result.status === 'up') up++; else down++;
        if (settings?.enabled && settings?.email && ['up', 'down'].includes(String(data.status)) && data.status !== result.status) {
          const subject = result.status === 'down' ? 'SKILVRA alert: ' + data.label + ' is down' : 'SKILVRA recovery: ' + data.label + ' is online';
          const message = result.status === 'down'
            ? data.label + ' (' + data.url + ') is unavailable. ' + (result.lastError || 'No HTTP response') + '. Checked at ' + result.checkedAt + '.'
            : data.label + ' (' + data.url + ') is responding again. Checked at ' + result.checkedAt + '.';
          try {
            if (await sendMonitorEmail(String(settings.email), subject, message)) alertsSent++;
          } catch (error) {
            console.error('SKILVRA scheduled email alert failed:', doc.id, error);
          }
        }
      } catch (error) {
        failed++;
        console.error('SKILVRA scheduled website check failed:', doc.id, error);
      }
      }));
    }
    return res.status(200).json({
      checked, up, down, failed, alertsSent,
      cadence: 'daily',
      note: 'Vercel Hobby runs once per day and checks the 24 oldest website checks first. Manual checks and link scans are available from the dashboard.',
    });
  } catch (error) {
    console.error('SKILVRA monitoring cron failed:', error);
    return res.status(500).json({ error: 'Scheduled monitoring failed.' });
  }
}

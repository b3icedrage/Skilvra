import { adminDb } from '../../server/firebase-admin.js';
import { getWhopApiBaseUrl, isWhopSandbox } from '../../server/whop.js';

// Scheduled for Fridays at 13:05 UTC (16:05 Africa/Nairobi).
// Deliberately fail closed: this endpoint does not move money until the
// platform's Whop payout capability, seller bank methods, and ledger rules
// have been verified and the feature is explicitly enabled.
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const expected = process.env.CRON_SECRET?.trim();
  const auth = String(req.headers?.authorization ?? '');
  if (!expected || auth !== `Bearer ${expected}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const scheduledAt = new Date();
  const enabled = process.env.WHOP_AUTO_WITHDRAWALS_ENABLED?.trim().toLowerCase() === 'true';
  if (!enabled) {
    return res.status(200).json({
      ok: true,
      status: 'paused_for_safety',
      scheduledAt: scheduledAt.toISOString(),
      schedule: 'Every Friday at 16:05 Africa/Nairobi',
      sandbox: isWhopSandbox(),
      moneyMoved: false,
      reason: 'Automatic withdrawals remain disabled until Whop platform standard_payout approval, seller KYC, active bank payout methods, and available-balance reconciliation are verified.',
    });
  }

  // Never fall through to a transfer implementation based only on booking
  // totals. A bank payout must be funded from the seller's verified Whop
  // balance and tied to a saved active payout method. The current app has
  // not yet implemented the auditable balance-reservation ledger required
  // to guarantee this safely.
  const apiKey = process.env.WHOP_API_KEY?.trim();
  const platformId = process.env.WHOP_COMPANY_ID?.trim();
  if (!apiKey || !platformId) {
    return res.status(503).json({ error: 'Whop API credentials are not configured.', moneyMoved: false });
  }

  try {
    const db = adminDb();
    const sellers = await db.collection('providers')
      .where('whopConnectedAccountId', '>=', 'biz_')
      .where('whopConnectedAccountId', '<', 'biz_\\uf8ff')
      .limit(500).get();
    return res.status(503).json({
      ok: false,
      status: 'activation_blocked',
      connectedSellerProfiles: sellers.size,
      moneyMoved: false,
      reason: 'Automatic payout execution is blocked: verified Whop available-balance reconciliation and an idempotent withdrawal reservation ledger must be completed before enabling real bank transfers.',
    });
  } catch (error) {
    console.error('Weekly seller withdrawal readiness check failed:', error);
    return res.status(500).json({ error: 'Could not complete payout readiness check.', moneyMoved: false });
  }
}

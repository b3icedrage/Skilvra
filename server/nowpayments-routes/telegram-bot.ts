import { adminDb } from '../firebase-admin.js';

const HELP = [
  'SKILVRA payout control',
  '/status — payout overview',
  '/pending — eligible payouts',
  '/pause — pause payout automation',
  '/resume — resume queue monitoring',
  '/help — commands',
  '',
  'This bot currently monitors and controls the queue. It does not submit NOWPayments transfers.'
].join('\n');

function allowed(req: any) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const supplied = String(req.headers['x-telegram-bot-api-secret-token'] ?? '');
  const configuredChat = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  const chatId = String(req.body?.message?.chat?.id ?? '');
  return Boolean(expected && supplied && supplied === expected &&
    configuredChat && chatId && chatId === configuredChat);
}

async function telegram(method: string, payload: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('Telegram bot is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`Telegram API returned ${response.status}`);
  return response.json();
}

async function send(chatId: string, text: string) {
  return telegram('sendMessage', { chat_id: chatId, text, disable_web_page_preview: true });
}

export default async function handler(req: any, res: any) {
  if (req.method === 'GET' && req.query?.setup) {
    const expected = process.env.TELEGRAM_SETUP_KEY?.trim();
    if (!expected || String(req.query.setup) !== expected) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
      const db = adminDb();
      const setupRef = db.collection('systemSettings').doc('telegramWebhookSetup');
      const prior = await setupRef.get();
      if (prior.exists && prior.data()?.completed) {
        return res.status(409).json({ error: 'Webhook setup already completed' });
      }
      const webhookUrl = 'https://skilvra-git-feat-nowpaymen-ea9400-uknownname1001-2393s-projects.vercel.app/api/telegram/payout-bot';
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      if (!secret || !process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_ADMIN_CHAT_ID) {
        return res.status(500).json({ error: 'Telegram Preview environment is incomplete' });
      }
      const result: any = await telegram('setWebhook', {
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ['message'],
        drop_pending_updates: false,
      });
      if (!result?.ok) throw new Error('Telegram rejected webhook registration');
      await setupRef.set({
        completed: true,
        webhookUrl,
        registeredAt: new Date(),
      }, { merge: true });
      return res.status(200).json({ ok: true, webhook: 'registered' });
    } catch (error) {
      console.error('Telegram webhook setup error:', error);
      return res.status(502).json({ error: 'Webhook registration failed' });
    }
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!allowed(req)) return res.status(401).json({ error: 'Unauthorized' });

  const message = req.body?.message;
  const chatId = String(message?.chat?.id ?? '');
  const command = String(message?.text ?? '').trim().split(/\s+/, 1)[0].split('@')[0].toLowerCase();
  if (!chatId || !command) return res.status(200).json({ ok: true });

  try {
    const db = adminDb();
    const settingsRef = db.collection('systemSettings').doc('payoutOperator');
    if (command === '/pause' || command === '/resume') {
      await settingsRef.set({
        paused: command === '/pause',
        updatedAt: new Date(),
        updatedVia: 'telegram',
      }, { merge: true });
      await send(chatId, command === '/pause'
        ? '⏸ SKILVRA payout queue monitoring is paused. No transfers are initiated by this command.'
        : '▶️ SKILVRA payout queue monitoring is resumed. This does not submit transfers.');
    } else if (command === '/status') {
      const [ready, paid, settings] = await Promise.all([
        db.collection('creatorPayouts').where('status', '==', 'ready_manual').get(),
        db.collection('creatorPayouts').where('status', '==', 'paid_manual').get(),
        settingsRef.get(),
      ]);
      await send(chatId, [
        'SKILVRA PAYOUT STATUS',
        `Eligible: ${ready.size}`,
        `Recorded as paid: ${paid.size}`,
        `Queue monitoring: ${settings.data()?.paused ? 'PAUSED' : 'ACTIVE'}`,
        'Transfer execution: NOT CONNECTED',
      ].join('\n'));
    } else if (command === '/pending') {
      const snapshot = await db.collection('creatorPayouts')
        .where('status', '==', 'ready_manual').limit(15).get();
      if (snapshot.empty) {
        await send(chatId, 'No eligible creator payouts are currently queued.');
      } else {
        const lines = snapshot.docs.map((doc) => {
          const p = doc.data();
          const amount = Number.isSafeInteger(p.creatorNetCents)
            ? (p.creatorNetCents / 100).toFixed(2) : 'amount unavailable';
          return `• ${doc.id}: ${amount} ${String(p.currency ?? 'USD')} · ${p.payoutCurrency ?? 'network not set'}`;
        });
        await send(chatId, `Eligible payouts (first ${snapshot.size}):\n${lines.join('\n')}`);
      }
    } else {
      await send(chatId, HELP);
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Telegram payout bot error:', error);
    return res.status(200).json({ ok: true });
  }
}

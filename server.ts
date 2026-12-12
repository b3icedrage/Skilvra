import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from './server/firebase-admin.js';
import {
  SUBSCRIPTION_PLANS,
  type WhopPlanId,
} from './src/utils/marketplace';
import {
  createWhopSubscriptionCheckout,
  isWhopLiveConfigured,
  performWhopMembershipAction,
  verifyWhopWebhookSignature,
  type WhopCheckoutSession,
} from './server/whop';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const checkoutSessions = new Map<string, WhopCheckoutSession>();
const webhookEventsLog: Array<{ id: string; type: string; receivedAt: string }> = [];

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Webhook endpoint needs raw body before express.json()
  app.post(
    '/api/whop/webhooks',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const secret = process.env.WHOP_WEBHOOK_SECRET?.trim() ?? '';
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
      const webhookId = String(req.header('webhook-id') ?? '');
      const webhookTimestamp = String(req.header('webhook-timestamp') ?? '');
      const webhookSignature = String(req.header('webhook-signature') ?? '');

      const verification = verifyWhopWebhookSignature(
        rawBody,
        { webhookId, webhookTimestamp, webhookSignature },
        secret
      );

      if (!verification.valid) {
        res.status(401).json({ error: verification.reason ?? 'Invalid webhook signature' });
        return;
      }

      try {
        const parsed = JSON.parse(rawBody) as { type?: string; data?: { id?: string } };
        webhookEventsLog.unshift({
          id: webhookId,
          type: String(parsed.type ?? 'unknown'),
          receivedAt: new Date().toISOString(),
        });
        if (webhookEventsLog.length > 25) webhookEventsLog.pop();
        res.status(200).json({ received: true });
      } catch {
        res.status(400).json({ error: 'Malformed JSON payload' });
      }
    }
  );

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      whopLiveConfigured: isWhopLiveConfigured(),
    });
  });

  app.get('/api/whop/config', (_req, res) => {
    res.json({
      mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
      plans: Object.values(SUBSCRIPTION_PLANS),
    });
  });

  app.post('/api/whop/checkout', (_req, res) => {
    res.status(410).json({
      error: 'This checkout route is retired. Create a booking and approve payment after delivery.',
    });
  });

  app.post('/api/whop/checkout/:checkoutId/confirm', (_req, res) => {
    res.status(410).json({
      error: 'Manual checkout confirmation is disabled. A Whop payment ID is required and must be verified server-side.',
    });
  });

  app.post('/api/whop/subscriptions/checkout', async (req, res) => {
    try {
      const user = await verifyFirebaseRequest(req);
      const body = req.body as Record<string, unknown>;
      const planId: WhopPlanId =
        body.planId === 'pro' || body.planId === 'studio' || body.planId === 'starter' ? body.planId : 'starter';
      const userId = user.uid;

      const appUrl = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
      const session = await createWhopSubscriptionCheckout({
        planId,
        userId,
        redirectUrl: appUrl,
      });

      checkoutSessions.set(session.checkoutId, session);
      res.status(201).json(session);
    } catch (err) {
      const status = err instanceof FirebaseRequestAuthError ? err.statusCode : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to initialize subscription checkout',
      });
    }
  });

  app.post('/api/whop/subscriptions/:membershipId/action', async (req, res) => {
    try {
      const user = await verifyFirebaseRequest(req);
      const membershipId = req.params.membershipId?.trim();
      const action = (req.body as { action?: unknown })?.action;
      if (!membershipId || (action !== 'cancel' && action !== 'pause' && action !== 'resume')) {
        res.status(400).json({ error: 'Invalid membership action' });
        return;
      }

      const subscription = await adminDb().collection('subscriptions').doc(user.uid).get();
      if (!subscription.exists || subscription.data()?.whopMembershipId !== membershipId) {
        res.status(403).json({ error: 'This membership does not belong to your account.' });
        return;
      }
      const result = await performWhopMembershipAction(membershipId, action);
      res.json({
        membershipId,
        status: result.status,
        syncedWithWhopApi: result.syncedWithWhopApi,
      });
    } catch (err) {
      const status = err instanceof FirebaseRequestAuthError ? err.statusCode : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Failed to update subscription',
      });
    }
  });


  // Skilvra AI chat: provider credentials stay server-side.
  app.post('/api/ai/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) { res.status(503).json({ error: 'AI is not connected yet. Add GEMINI_API_KEY to the Vercel server environment to enable responses.' }); return; }
    const body = req.body as { messages?: Array<{ role?: string; content?: string }>; system?: string };
    const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    if (!messages.length || messages.some(m => typeof m.content !== 'string' || !['user','assistant'].includes(String(m.role)))) { res.status(400).json({ error: 'Send a valid conversation first.' }); return; }
    try {
      const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: String(body.system ?? 'You are Skilvra AI.').slice(0,22000) }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0,18000) }] })), generationConfig: { temperature: 0.7, maxOutputTokens: 1800 } })
      });
      const result = await upstream.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
      if (!upstream.ok) { res.status(502).json({ error: result.error?.message ?? 'AI provider request failed.' }); return; }
      const answer = result.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('').trim();
      if (!answer) { res.status(502).json({ error: 'AI provider returned an empty response.' }); return; }
      res.json({ text: answer });
    } catch (error) { res.status(502).json({ error: error instanceof Error ? error.message : 'AI request failed.' }); }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Guildwork server listening on http://0.0.0.0:${port}`);
  });
}

startServer();

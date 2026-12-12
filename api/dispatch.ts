import type { IncomingMessage } from 'node:http';
import { adminAuth, adminDb } from '../server/firebase-admin';
import { buildStudioSystemPrompt, getNvidiaModel } from './_lib/studio-ai';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type ApiRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  socket: IncomingMessage['socket'];
};
type ApiResponse = {
  status(code: number): ApiResponse;
  json(value: unknown): void;
};

function hasFirebaseAdminCredentials(): boolean {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return false;
  try {
    const account = JSON.parse(raw) as { project_id?: string; client_email?: string; private_key?: string };
    return Boolean(account.project_id && account.client_email && account.private_key);
  } catch {
    return false;
  }
}

const windows = new Map<string, { startedAt: number; count: number }>();

function allowed(key: string): boolean {
  const now = Date.now();
  const current = windows.get(key);
  if (!current || now - current.startedAt >= 60_000) {
    windows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= 20) return false;
  current.count += 1;
  return true;
}

async function readBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > 512 * 1024) throw new Error('Request body is too large.');
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > 512 * 1024) throw new Error('Request body is too large.');
    chunks.push(buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) as Record<string, unknown> : {};
}

export const config = { api: { bodyParser: false } };

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
  const rawPath = req.query?.path;
  const path = Array.isArray(rawPath) ? rawPath.join('/') : rawPath || '';
  const apiKey = process.env.NVIDIA_API_KEY?.trim();

  if (path === 'health') {
    return res.status(200).json({
      ok: true,
      product: 'Skilvra AI',
      aiConfigured: Boolean(apiKey),
      firebaseAdminConfigured: hasFirebaseAdminCredentials(),
      provider: apiKey ? 'NVIDIA NIM' : null,
    });
  }

  if (!['ai/chat', 'ai/usage'].includes(path)) return res.status(404).json({ error: 'API route not found.' });

  const authHeader = String(req.headers.authorization || '');
  const tokenMatch = authHeader.match(/^Bearer (.+)$/i);
  if (!tokenMatch) return res.status(401).json({ error: 'Sign in to use your Skilvra workspace.' });

  let uid: string;
  try {
    const decoded = await adminAuth().verifyIdToken(tokenMatch[1], true);
    uid = decoded.uid;
  } catch {
    return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }

  const db = adminDb();
  const month = new Date().toISOString().slice(0, 7);
  const usageRef = db.collection('aiUsage').doc(uid + '_' + month);
  const subscriptionRef = db.collection('aiSubscriptions').doc(uid);
  const [usageSnap, subscriptionSnap] = await Promise.all([usageRef.get(), subscriptionRef.get()]);
  const subscription = subscriptionSnap.data();
  const activePlan = subscription?.status === 'active' ? String(subscription.plan || 'free') : 'free';
  const limits: Record<string, number> = { free: 40, pro: 1200, business: 5000 };
  const limit = limits[activePlan] || limits.free;
  const used = Number(usageSnap.data()?.count || 0);

  if (path === 'ai/usage') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
    return res.status(200).json({ plan: activePlan, used, limit, remaining: Math.max(0, limit - used), month });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!apiKey) {
    return res.status(503).json({
      error: 'AI is not connected yet. Add NVIDIA_API_KEY to the Vercel server environment.',
    });
  }

  const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  if (!allowed(clientKey)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  }

  let body: Record<string, unknown>;
  try {
    body = await readBody(req);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === 'Request body is too large.';
    return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'This request is too large. Shorten the conversation or remove some context and try again.' : 'Invalid JSON request body.' });
  }

  const messages = Array.isArray(body.messages) ? body.messages as ChatMessage[] : [];
  if (!messages.length || messages.length > 20 || messages[messages.length - 1]?.role !== 'user' || messages.some(message =>
    !message ||
    !['user', 'assistant'].includes(message.role) ||
    typeof message.content !== 'string' ||
    message.content.length > 18_000
  )) {
    return res.status(400).json({ error: 'Send 1–20 valid messages, ending with a user message. Each message must be under 18,000 characters.' });
  }

  const reservation = await db.runTransaction(async tx => {
    const snap = await tx.get(usageRef);
    const count = Number(snap.data()?.count || 0);
    if (count >= limit) return { allowed: false, count };
    tx.set(usageRef, { uid, month, count: count + 1, updatedAt: new Date() }, { merge: true });
    return { allowed: true, count: count + 1 };
  });
  if (!reservation.allowed) {
    return res.status(429).json({ error: `You've reached your ${activePlan} plan's monthly AI limit. Upgrade your plan or try again next month.`, usage: { used: reservation.count, limit, plan: activePlan } });
  }

  async function releaseUsage() {
    await db.runTransaction(async tx => {
      const snap = await tx.get(usageRef);
      const count = Number(snap.data()?.count || 0);
      if (count > 0) tx.set(usageRef, { count: count - 1, updatedAt: new Date() }, { merge: true });
    });
  }

  const model = getNvidiaModel();
  const chatMessages = [
    { role: 'system', content: buildStudioSystemPrompt(body.studio, body.context) },
    ...messages.map(message => ({ role: message.role, content: message.content })),
  ];

  try {
    const upstream = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: chatMessages,
        temperature: 0.7,
        max_tokens: 1200,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: AbortSignal.timeout(55_000),
    });

    const rawResponse = await upstream.text();
    let result: {
      choices?: Array<{ message?: { content?: string | null } }>;
      error?: { message?: string };
    } = {};
    try {
      result = JSON.parse(rawResponse) as typeof result;
    } catch {
      console.error('[Skilvra NVIDIA] Non-JSON response', { status: upstream.status, model, body: rawResponse.slice(0, 400) });
    }

    if (!upstream.ok) {
      const providerMessage = result.error?.message || 'NVIDIA returned an unreadable error response.';
      console.error('[Skilvra NVIDIA] Upstream request failed', { status: upstream.status, model, message: providerMessage.slice(0, 400) });
      const friendlyMessage = upstream.status === 401 || upstream.status === 403
        ? 'NVIDIA rejected the API key. Check that the Vercel NVIDIA_API_KEY is valid.'
        : upstream.status === 404
          ? 'The configured NVIDIA model was not found. Check NVIDIA_NIM_MODEL.'
          : upstream.status === 429
            ? 'NVIDIA rate limit reached. Please wait a moment and try again.'
            : upstream.status >= 500
              ? 'NVIDIA is temporarily unable to serve this model. Please try again shortly.'
              : providerMessage;
      await releaseUsage();
      return res.status(upstream.status === 429 ? 429 : 502).json({ error: friendlyMessage });
    }

    const answer = result.choices?.[0]?.message?.content?.trim();
    if (!answer) { await releaseUsage(); return res.status(502).json({ error: 'NVIDIA returned an empty response.' }); }
    return res.status(200).json({ text: answer, provider: 'NVIDIA NIM', model, usage: { used: reservation.count, limit, plan: activePlan } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'The NVIDIA AI request timed out. Please try again.'
      : 'The NVIDIA AI request failed. Please try again.';
    await releaseUsage();
    return res.status(502).json({ error: message });
  }
  } catch (error) {
    console.error('[Skilvra API] Unhandled request error', error instanceof Error ? error.message : 'Unknown error');
    return res.status(500).json({ error: 'Skilvra could not complete this request because of a server configuration or database error. Please try again shortly.' });
  }
}

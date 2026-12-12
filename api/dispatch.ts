import type { IncomingMessage } from 'node:http';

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
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) as Record<string, unknown> : {};
}

export const config = { api: { bodyParser: false } };

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const rawPath = req.query?.path;
  const path = Array.isArray(rawPath) ? rawPath.join('/') : rawPath || '';
  const apiKey = process.env.NVIDIA_API_KEY?.trim();

  if (path === 'health') {
    return res.status(200).json({
      ok: true,
      product: 'Skilvra AI',
      aiConfigured: Boolean(apiKey),
      provider: apiKey ? 'NVIDIA NIM' : null,
    });
  }

  if (path !== 'ai/chat') return res.status(404).json({ error: 'API route not found.' });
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
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-20) as ChatMessage[] : [];
  if (!messages.length || messages.some(message =>
    !message ||
    !['user', 'assistant'].includes(message.role) ||
    typeof message.content !== 'string' ||
    message.content.length > 18_000
  )) {
    return res.status(400).json({ error: 'Send a valid conversation. Each message must be under 18,000 characters.' });
  }

  const model = process.env.NVIDIA_NIM_MODEL?.trim() || 'openai/gpt-oss-20b';
  const chatMessages = [
    { role: 'system', content: String(body.system || 'You are Skilvra AI.').slice(0, 22_000) },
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
        max_tokens: 1800,
        stream: false,
      }),
      signal: AbortSignal.timeout(55_000),
    });

    const result = await upstream.json() as {
      choices?: Array<{ message?: { content?: string | null } }>;
      error?: { message?: string };
    };

    if (!upstream.ok) {
      const providerMessage = result.error?.message || 'The NVIDIA AI service could not complete the request.';
      return res.status(upstream.status === 429 ? 429 : 502).json({ error: providerMessage });
    }

    const answer = result.choices?.[0]?.message?.content?.trim();
    if (!answer) return res.status(502).json({ error: 'NVIDIA returned an empty response.' });
    return res.status(200).json({ text: answer, provider: 'NVIDIA NIM', model });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'The NVIDIA AI request timed out. Please try again.'
      : 'The NVIDIA AI request failed. Please try again.';
    return res.status(502).json({ error: message });
  }
}

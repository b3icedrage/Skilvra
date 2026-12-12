import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStudioSystemPrompt, getNvidiaModel } from './api/_lib/studio-ai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ChatMessage = { role: 'user' | 'assistant'; content: string };
const requestWindows = new Map<string, { startedAt: number; count: number }>();

function allowRequest(key: string): boolean {
  const now = Date.now();
  const current = requestWindows.get(key);
  if (!current || now - current.startedAt >= 60_000) {
    requestWindows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= 20) return false;
  current.count += 1;
  return true;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      product: 'Skilvra AI',
      aiConfigured: Boolean(process.env.NVIDIA_API_KEY?.trim()),
      provider: process.env.NVIDIA_API_KEY?.trim() ? 'NVIDIA NIM' : null,
      mode: 'local-only',
    });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const apiKey = process.env.NVIDIA_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI is not connected yet. Add NVIDIA_API_KEY to the server environment to enable AI responses.',
      });
      return;
    }

    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (!allowRequest(clientKey)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const body = req.body as { messages?: ChatMessage[]; studio?: string; context?: string };
    const incomingMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages = incomingMessages.slice(-20) as ChatMessage[];
    if (
      incomingMessages.length === 0 ||
      incomingMessages.length > 60 ||
      incomingMessages[incomingMessages.length - 1]?.role !== 'user' ||
      messages.some(message =>
        !message ||
        !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' ||
        message.content.length > 18_000
      )
    ) {
      res.status(400).json({ error: 'Send a valid conversation of up to 60 messages, ending with a user message. Each message must be under 18,000 characters.' });
      return;
    }

    try {
      const model = getNvidiaModel();
      const upstream = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: buildStudioSystemPrompt(body.studio, body.context) },
            ...messages,
          ],
          temperature: 0.7,
          max_tokens: 1600,
          stream: false,
          chat_template_kwargs: { enable_thinking: false },
        }),
        signal: AbortSignal.timeout(55_000),
      });

      const raw = await upstream.text();
      let result: { choices?: Array<{ message?: { content?: string | null } }>; error?: { message?: string } } = {};
      try { result = JSON.parse(raw) as typeof result; }
      catch { /* Provider errors may be plain text; return a safe message below. */ }

      if (!upstream.ok) {
        const message = upstream.status === 401 || upstream.status === 403
          ? 'NVIDIA rejected the API key. Check NVIDIA_API_KEY in your server environment.'
          : upstream.status === 429
            ? 'NVIDIA rate limit reached. Please wait a moment and try again.'
            : upstream.status >= 500
              ? 'NVIDIA is temporarily unable to serve this model. Please try again shortly.'
              : result.error?.message || 'The NVIDIA AI service could not complete the request.';
        res.status(upstream.status === 429 ? 429 : 502).json({ error: message });
        return;
      }

      const answer = result.choices?.[0]?.message?.content?.trim();
      if (!answer) {
        res.status(502).json({ error: 'NVIDIA returned an empty response.' });
        return;
      }
      res.json({ text: answer, provider: 'NVIDIA NIM', model });

    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'The AI request failed.',
      });
    }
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

  app.listen(port, '127.0.0.1', () => {
    console.log(`Skilvra AI server listening on http://127.0.0.1:${port}`);
  });
}

startServer();

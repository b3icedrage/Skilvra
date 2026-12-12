import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      product: 'Skilvra AI',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI is not connected yet. Add GEMINI_API_KEY to the server environment to enable AI responses.',
      });
      return;
    }

    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (!allowRequest(clientKey)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const body = req.body as { messages?: ChatMessage[]; system?: string };
    const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    if (
      messages.length === 0 ||
      messages.some(message =>
        !message ||
        !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' ||
        message.content.length > 18_000
      )
    ) {
      res.status(400).json({ error: 'Send a valid conversation. Each message must be under 18,000 characters.' });
      return;
    }

    try {
      const upstream = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: String(body.system || 'You are Skilvra AI.').slice(0, 22_000) }],
            },
            contents: messages.map(message => ({
              role: message.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: message.content }],
            })),
            generationConfig: { temperature: 0.7, maxOutputTokens: 1800 },
          }),
        }
      );

      const result = await upstream.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };

      if (!upstream.ok) {
        res.status(502).json({ error: result.error?.message || 'The AI provider could not complete the request.' });
        return;
      }

      const answer = result.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
      if (!answer) {
        res.status(502).json({ error: 'The AI provider returned an empty response.' });
        return;
      }
      res.json({ text: answer });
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

  app.listen(port, '0.0.0.0', () => {
    console.log(`Skilvra AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();

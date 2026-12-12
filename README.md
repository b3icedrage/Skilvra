# Skilvra AI

Skilvra is an all-in-one AI workspace for everyone.

## Product areas

- **AI Assistant** — chat, explanations, planning and problem solving.
- **AI Automation** — design workflows with triggers, actions and conditions. Live integrations and execution are not enabled in this first release.
- **Content Studio** — draft marketing copy, social posts, emails, documents and ideas.
- **Data Analyst** — upload CSV, JSON, TXT or Markdown files and ask questions about their contents. PDF and Excel parsing are not enabled yet.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by the server.

## AI provider setup

Set `GEMINI_API_KEY` as a **server-side** environment variable in Vercel (and in `.env` for local development). Never prefix it with `VITE_` or place it in browser code. The app uses Gemini 2.5 Flash through the server-side `/api/ai/chat` endpoint.

The API includes basic per-IP in-memory request limiting. For a public production launch, add durable rate limiting, authentication, quotas, abuse monitoring and billing enforcement before accepting paid users.

## Product and billing status

This branch removes the old marketplace API routing and scheduled seller-withdrawal jobs from the active Vercel configuration. It does not collect creator payments, process service bookings, or pay out users.

The workspace currently has a Free label. Subscription checkout, paid-plan entitlements, usage metering and billing webhooks are not connected yet. Do not advertise paid subscriptions as active until those systems are implemented and tested.

## Current limitations

- AI responses require a valid `GEMINI_API_KEY`.
- Automation is a workflow-design assistant, not an execution engine.
- Data uploads currently read CSV, JSON, TXT and Markdown text in the browser; PDF/XLSX parsing and large-file processing are not implemented.
- Chat history is held in the current browser session and is not yet persisted to an account.

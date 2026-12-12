# Skilvra AI

Skilvra is an all-in-one AI workspace for everyone.

## Product areas

- **AI Assistant** — chat, explanations, planning and problem solving.
- **Business Studio** — business planning, launch strategy, budgets and marketing.
- **Creative Studio** — social content, campaigns, documents and ideas.
- **Automation Studio** — design workflows with triggers, actions and conditions. Live integrations and execution are not enabled yet.
- **Data Studio** — upload CSV, JSON, TXT or Markdown files and ask questions about their contents. PDF and Excel parsing are not enabled yet.
- **Learning & Career** — learning plans, CV improvement and interview preparation.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by the server.

## AI provider setup

Skilvra uses NVIDIA NIM through its OpenAI-compatible chat-completions API.

Set `NVIDIA_API_KEY` as a **server-side** environment variable in Vercel (and in `.env` for local development). Never prefix it with `VITE_` or place it in browser code.

The default model is `openai/gpt-oss-20b`. You can optionally override it with `NVIDIA_NIM_MODEL` using a model identifier available to your NVIDIA API key. The server sends requests to `https://integrate.api.nvidia.com/v1/chat/completions`.

The API includes basic per-IP in-memory request limiting. NVIDIA's hosted free endpoints have provider-defined usage limits and are intended for prototyping; confirm the current terms and production eligibility in NVIDIA's documentation before a public launch. For production, add durable rate limiting, authentication, quotas, abuse monitoring and billing enforcement.

## Product and billing status

This branch does not collect creator payments, process service bookings, or pay out users.

Subscription checkout, paid-plan entitlements, usage metering and billing webhooks are not connected yet. Do not advertise paid subscriptions as active until those systems are implemented and tested.

## Current limitations

- AI responses require a valid `NVIDIA_API_KEY`.
- Automation is a workflow-design assistant, not an execution engine.
- Data uploads currently read CSV, JSON, TXT and Markdown text in the browser; PDF/XLSX parsing and large-file processing are not implemented.
- Chat history is held in the current browser session and is not yet persisted to an account.

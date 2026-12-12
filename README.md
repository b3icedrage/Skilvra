# Skilvra AI

Skilvra is an all-in-one AI workspace for everyone.

## Product areas

- **AI Assistant** — chat, explanations, planning and problem solving.
- **Business Studio** — business planning, launch strategy, budgets and marketing.
- **Creative Studio** — social content, campaigns, documents and ideas.
- **Automation Studio** — design workflows with triggers, actions and conditions. Live integrations and execution are not enabled yet.
- **Data Studio** — upload CSV, JSON, TXT or Markdown files and ask questions about their contents. PDF and Excel parsing are not enabled yet.
- **Learning & Career** — learning plans, CV improvement and interview preparation.

## Accounts and saved conversations

- Firebase Authentication supports email/password and Google sign-in.
- Signed-in users can save and reopen their own AI conversations across devices.
- Firestore rules restrict each conversation to its owning Firebase user.
- AI chat requests require a Firebase ID token verified by Firebase Admin on the server.
- Never expose the Firebase Admin service-account JSON to the browser.

## AI usage plans

The server enforces monthly AI message limits using Firestore transactions:

| Plan | Monthly AI messages |
|---|---:|
| Free | 40 |
| Pro | 1,200 |
| Business | 5,000 |

The server reads paid entitlements from the server-managed `aiSubscriptions/{uid}` collection. Client-side plan selection cannot grant a paid plan. A trusted payment-provider webhook must verify successful subscription events and update this collection before paid access is enabled.

**Paid checkout and webhook integration are not connected yet.** The plan screen is informational and does not take payments. Choose a billing provider and configure its verified webhook before enabling paid upgrades.

Usage is tracked in `aiUsage/{uid_YYYY-MM}`. Failed provider calls release the reserved message count. The current per-IP in-memory limiter is supplemental; the Firestore account quota is the durable monthly limit.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env
npm run dev
```

The Vite client reads Firebase web configuration from the environment. The deployed Vercel API uses `api/dispatch.ts` and the Firebase Admin service account. Local development and Vercel now share the same server-side studio prompt engine and NVIDIA NIM model configuration. Vercel additionally enforces Firebase authentication and monthly Firestore quotas; local development uses its local IP rate limiter and is intended only for the developer's device.

## Environment variables

Set these in Vercel:

- `NVIDIA_API_KEY` — server-side NVIDIA NIM key.
- `NVIDIA_NIM_MODEL` — optional model override; default is `nvidia/nemotron-3.5-bolt-e4b`.
- `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_APP_ID`, `FIREBASE_MESSAGING_SENDER_ID` — Firebase web app configuration.
- `FIREBASE_SERVICE_ACCOUNT_JSON` — Firebase Admin service-account JSON, server-side only.

Never prefix `NVIDIA_API_KEY` or `FIREBASE_SERVICE_ACCOUNT_JSON` with `VITE_`.

## Current limitations

- AI responses require a valid `NVIDIA_API_KEY`.
- Automation is a workflow-design assistant, not an execution engine.
- Data Studio accepts CSV, JSON, TXT and Markdown files up to 1 MB, creates a browser-side row/column/numeric profile with compact numeric bar previews, and sends a bounded text excerpt to AI. PDF/XLSX parsing and large-file processing are not implemented.
- Creative Studio generates text and creative concepts; direct image generation and export integrations are not connected.
- Automation Studio designs workflows but does not execute external integrations.
- Pro and Business checkout, payment webhooks, cancellation handling and customer billing portal are not connected.
- Team collaboration and multi-seat Business workspaces are planned, not active.


## Shared AI engine

All six studios call the same server-side NVIDIA NIM service. The browser sends a studio identifier and optional reference context; the server selects the trusted specialist instructions, adds shared safety and accuracy rules, and calls the configured NVIDIA model. This keeps provider configuration, model selection and studio behavior consistent across the app.

Studio behavior:
- **AI Assistant:** explanations, planning, research from supplied context and problem solving.
- **Business Studio:** idea validation, customer definition, pricing, budgets, launch plans and marketing.
- **Creative Studio:** ready-to-use copy, campaigns, social posts, scripts and creative concepts.
- **Automation Studio:** workflow specifications with triggers, actions, conditions, permissions, error handling and success metrics.
- **Data Studio:** dataset profiling, transparent calculations, anomalies and data-quality caveats.
- **Learning & Career:** step-by-step tutoring, exercises, CV support and interview practice.

Data profiling is performed in the browser for supported text-based files. Numeric summaries are descriptive and should not be treated as proof of causation or statistical significance.

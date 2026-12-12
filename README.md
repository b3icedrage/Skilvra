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

## Preview deployment checklist

For a working Vercel Preview, configure these environment variables on the **Preview** environment before deploying:

- `NVIDIA_API_KEY` — server-only NVIDIA NIM key.
- `FIREBASE_SERVICE_ACCOUNT_JSON` — server-only Firebase Admin service-account JSON.
- `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_APP_ID`, and `FIREBASE_MESSAGING_SENDER_ID` — Firebase web app configuration used by the browser.
- `NVIDIA_NIM_MODEL` — optional model override; the default is documented above.

Never add the NVIDIA key or Firebase service-account JSON to a `VITE_*` variable, source file, commit, or browser-visible setting. Use the same Firebase project for the web app and Admin service account. Deploy the repository's `firestore.rules` to that project before testing saved conversations.

If Firebase web settings are absent, the Preview now renders a setup notice instead of crashing on startup. Sign-in, saved conversations and server AI requests still require the real Firebase configuration. The health endpoint reports whether NVIDIA and Firebase Admin settings are present; presence is not the same as a successful provider/database connection.

### Suggested smoke-test sequence

1. Open the Preview on desktop and a phone; confirm the six studio tabs switch and the mobile navigation remains usable.
2. Create an account with email/password, then sign in again. Test Google sign-in only after the Firebase OAuth authorized domains are configured.
3. Send a short prompt in each of the six studios and confirm the selected studio's specialist behaviour.
4. Open a saved conversation, send a follow-up, regenerate the latest answer, copy a reply, export the transcript, and delete a conversation.
5. In Data Studio, upload a small CSV, JSON, Markdown and text file. Confirm the detected columns, numeric summaries and AI context. PDF and Excel import are not included yet.
6. Confirm the monthly usage count changes after a successful response and that invalid/expired sessions are rejected.
7. Test missing NVIDIA/Firebase configuration and provider rate-limit errors; the UI should show a useful message rather than a blank screen.
8. Verify that no checkout, seller marketplace, payout, or live automation action is shown as active.

## Product boundaries for this test build

Skilvra is being tested as an AI workspace with six studios. It is not a seller marketplace and does not handle creator payouts. Automation creates workflow designs only; it does not run external integrations. Data Studio currently reads CSV, JSON, Markdown and plain-text files in the browser, with a small upload limit. Pro and Business plans are displayed as coming soon; there is no active subscription checkout or paid entitlement activation in this build.

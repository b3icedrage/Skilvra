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

The Vite client reads Firebase web configuration from the environment. The deployed Vercel API uses `api/dispatch.ts` and the Firebase Admin service account. The local Express development server has not yet been migrated to the NVIDIA + authenticated API flow; use a Vercel preview to test the complete account and usage flow.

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
- Data uploads currently read CSV, JSON, TXT and Markdown text in the browser; PDF/XLSX parsing and large-file processing are not implemented.
- Pro and Business checkout, payment webhooks, cancellation handling and customer billing portal are not connected.
- Team collaboration and multi-seat Business workspaces are planned, not active.


## Workspace suite (feature branch MVP)

The workspace home includes four additional productivity tools:

- **Desk** — create, complete, filter and remove project tasks.
- **Bookings** — draft service listings with duration and optional price.
- **Sites** — edit a landing-page headline, description and brand colour, preview it, and export a standalone HTML draft.
- **Automation** — create workflow blueprints and record local simulations.

These four tools currently persist to browser local storage on the current device. They do not yet sync between devices or provide public customer-facing booking pages, appointment reminders, hosted websites, custom domains, or external automation execution.

AI conversations also include per-response copy and full-conversation text export actions.

## Remaining production integrations

- **Billing:** checkout, verified subscription webhooks, cancellation handling and customer portal still require a configured payment provider. No paid access is granted by the UI.
- **Bookings:** production scheduling, customer notifications and payment checkout require a booking/notification provider and secure server integration.
- **Sites:** hosting, publishing, custom domains and managed forms require a deployment service integration.
- **Automation:** real triggers, connected third-party actions, background execution and delivery logs require secure server-side connectors.
- **Data Studio:** PDF and Excel parsing and larger-file processing are not yet implemented.
- **Collaboration:** shared projects, team permissions and cross-device sync for Desk/Bookings/Sites/Automation are not yet implemented.

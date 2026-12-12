# SKILVRA — Next.js App Router edition

This application lives in `next-app/` so the existing Vite application and production configuration remain intact during migration. To deploy this edition on Vercel, import the same repository and set **Root Directory** to `next-app`; Framework Preset should be Next.js. Do not change the existing production project until the preview is verified.

## Install and run

```bash
cd next-app
npm install
cp .env.example .env.local
npm run dev
```

Set the Firebase public web configuration, `FIREBASE_SERVICE_ACCOUNT_JSON`, and `NVIDIA_API_KEY` in the Next.js Vercel project. The API imports the repository's existing Firebase Admin and studio prompt modules. The service marketplace uses provider-owned Whop checkout URLs: Skilvra redirects buyers to the provider's checkout and never holds or pays out service funds.

## Current implementation boundaries

- Firebase email/password authentication and server-verified AI requests.
- Six studio workspaces, motion-based Liquid Tabs, file-backed CSV/JSON analysis, and saved local conversation state.
- Marketplace listing creation and Whop checkout link flow are implemented in the interface; durable marketplace storage and production Firestore security rules must be configured before public launch.
- Subscription cards are informational; paid subscription checkout and verified billing webhooks must be connected before charging for Pro or Business.
- Currency values use the live public exchange-rate feed when available; rates are indicative and should not be used to settle payments.
- Automation Studio designs workflows; it does not execute external integrations.


The CI workflow builds this directory independently of the legacy root application.

## Vercel preview setup

This Next.js app is intentionally isolated from the existing Vite application and should be deployed as its own Vercel project.

- Connect GitHub repository: `b3icedrage/Skilvra`
- Framework preset: **Next.js**
- Root Directory: **`next-app`**
- Install command: `npm install`
- Build command: `npm run build`
- Use a non-production branch such as `feat/nextjs-skilvra-platform` for preview deployments.
- Do not attach the existing `skilvra.vercel.app` production domain to this preview project.

### Required environment variables

Set these in the new Vercel project (Preview and Development):

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_SERVICE_ACCOUNT_JSON` (server-only service account JSON)
- `NVIDIA_API_KEY` (server-only NVIDIA NIM API key)
- `NVIDIA_NIM_MODEL` (defaults to `nvidia/nemotron-3.5-bolt-e4b`)

Never prefix private keys or service-account credentials with `NEXT_PUBLIC_`. The UI can render without Firebase configuration, but account sign-in, cloud conversation sync, and authenticated AI requests require the Firebase variables. AI generation also requires a valid NVIDIA key.

The marketplace currently redirects to provider-owned Whop checkout URLs. It does not collect or custody service payments. SaaS subscription checkout, production billing webhooks, provider OAuth linking, order lifecycle/reviews, featured-listing payments, and production moderation/security review are not enabled yet.

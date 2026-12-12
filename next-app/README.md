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

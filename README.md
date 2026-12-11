# Skilvra

Skilvra is a service marketplace with buyer requests, seller acceptance, work delivery, buyer approval, Whop payment verification and connected-account seller transfers.

## Current implementation

- Booking requests are created before payment.
- Sellers receive in-app booking notifications and can accept or decline.
- Sellers can upload multiple delivery files to private Firebase Storage.
- Buyer downloads are blocked by Storage Rules until the booking is paid.
- Delivery access expires after 72 hours; Storage Rules enforce the cutoff, while Vercel's Hobby plan runs physical cleanup daily, so object deletion can lag the access cutoff by up to 24 hours.
- Because Firebase Storage Rules can read only the default Firestore database when multiple databases are active, a server-only `storageBookings` authorization mirror is maintained in the default database. The marketplace's main data remains in its named Firestore database.
- Buyer checkout is created only after a seller submits work.
- The Vercel webhook endpoint at `/api/whop/webhook` verifies Whop signatures, retrieves the payment directly from Whop, checks company, checkout, amount, currency and payment state against the booking, marks the booking paid idempotently, updates the Storage authorization mirror, and attempts an idempotent seller transfer.
- Seller onboarding uses Whop connected accounts and embedded identity/payout components.

## Required production configuration

The app's public Firebase client configuration and Whop checkout credentials already exist in Vercel. The server-only workflows also require:

### Vercel environment variables

Add these under Project → Settings → Environment Variables (Production):

- `FIREBASE_SERVICE_ACCOUNT_JSON` — the full JSON private-key file for a dedicated Firebase service account. Store it as **Sensitive**. Never put it in client-side `VITE_*` variables.
- `FIREBASE_PROJECT_ID` — Firebase project ID.
- `FIREBASE_STORAGE_BUCKET` — the exact Firebase Storage bucket name.
- `FIREBASE_DATABASE_ID` — Firestore database ID; defaults to `ai-studio-f2f56a67-4751-4b1b-b39b-1fcedb8d3f72`.
- `CRON_SECRET` — a random secret used by the scheduled 72-hour cleanup endpoint.

The Firebase service account needs permission to verify Firebase ID tokens, read/write both the named marketplace database and the default authorization-mirror database, and delete expired Storage objects. Use a dedicated service account and least-privilege IAM roles. The Firebase project must also have a `(default)` Firestore database provisioned; the app's marketplace database is a separate named database. Storage Rules deployment may prompt to enable Storage Rules access to Firestore.

### GitHub Actions secrets for publishing Firebase rules

The workflow `.github/workflows/firebase-rules.yml` is **manual only** so a normal application deployment does not silently change live authorization rules for existing users. Add these repository Actions secrets:

- `FIREBASE_SERVICE_ACCOUNT_JSON` — the service-account JSON.
- `FIREBASE_PROJECT_ID` — Firebase project ID (optional; defaults to `getrich1-bde92`).

After reviewing the rule changes and confirming the intended Firebase project, run **Actions → Deploy Firebase security rules → Run workflow**. The workflow deploys both Firestore and Storage rules. Rule files in this repository are not active in Firebase until that workflow succeeds.

### Whop permissions and webhook

The Whop API key used by the server must have permission to create connected seller accounts, create access tokens, read seller ledger/verification status, create checkout configurations, read payments, and transfer funds between accounts. The platform company ID must be set as `WHOP_COMPANY_ID`.

Configure a Whop webhook to send `payment.succeeded` events to:

`https://skilvra.vercel.app/api/whop/webhook`

Set the corresponding signing secret as `WHOP_WEBHOOK_SECRET` in Vercel. The webhook allows payment recovery if the buyer closes the browser before returning from checkout.

## Important payment semantics

The server transfers the seller's service amount (booking subtotal) to the seller's connected Whop account. The platform fee remains with the platform. The transfer credits the seller's Whop account; the seller's actual bank withdrawal is subject to Whop's KYC, payout-method, country and withdrawal rules. This is not an escrow or regulated trust-account claim.

## Local checks

- `bun run build` builds the browser app.
- Firebase security rules are deployed separately through the manual GitHub Actions workflow above.

## Base Sepolia USDC escrow (test-only)

The repository now includes a separate non-upgradeable USDC escrow prototype under `contracts/SkilvraUsdcEscrow.sol`. It is hard-locked to chain ID 84532 (Base Sepolia), and the deployment script only permits the Base Sepolia network. It is not connected to live checkout or booking settlement and must not be represented as a production escrow.

- Buyer funds a unique booking escrow with USDC.
- Seller accepts and marks delivery.
- Buyer releases funds after delivery, or can refund before seller acceptance.
- Buyer or seller can open a dispute after acceptance; the configured arbiter resolves it.
- Platform fee is deducted from the seller's gross share.
- No automatic timeout release is implemented.
- The initial contract has an immutable arbiter and fee recipient; deployment choices are irreversible.

See [Base Sepolia escrow setup](docs/BASE_SEPOLIA_ESCROW.md). Install dependencies, then run `bun run escrow:compile` and `bun run escrow:test`. Deployment requires a separately controlled Base Sepolia test wallet and explicit arbiter/fee-recipient addresses. Never commit private keys. Do not deploy or accept real funds; a production version requires independent smart-contract review, wallet ownership confirmation, legal/compliance review, and a separately reviewed integration with booking records and payment/refund policies.


## Stripe Connect migration (test-mode development branch)

The Stripe Connect implementation is isolated on `feat/stripe-connect-15-85-test`. It adds:
- `POST /api/stripe/connect`: authenticated seller onboarding link.
- `POST /api/stripe/booking-checkout`: buyer checkout for a delivered booking using a destination charge and a 15% application fee.
- `POST /api/stripe/webhook`: raw-body Stripe signature verification and idempotent `payment_intent.succeeded` handling.
- `server/stripe.test.ts`: unit tests for the 15/85 split and webhook signature validation.

Required Preview environment variables:
- `STRIPE_SECRET_KEY`: use an `sk_test_` key only.
- `STRIPE_WEBHOOK_SECRET`: test-mode webhook signing secret.
- `APP_URL`: Preview URL used for return links.

Configure the Stripe test webhook at `/api/stripe/webhook` for `payment_intent.succeeded`. Do not enable live keys or deploy this branch to production until the platform's country eligibility, connected-account capabilities, refunds/disputes, and payout behavior have been verified with Stripe. The 15% application fee is calculated from the gross service amount; Stripe processing fees may be charged separately to the platform depending on the Stripe account configuration. This branch is a test-mode integration foundation and must be run through CI and Stripe test-mode end-to-end checks before production use.

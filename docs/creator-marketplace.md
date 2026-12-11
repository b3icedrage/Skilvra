# SKILVRA Creator Marketplace

SKILVRA is a global-facing digital-product marketplace with two earning paths: creators publish products and promoters share tracked referral links.

## Current MVP

- Firebase email/password authentication; verified email is required for marketplace actions.
- Public product catalog with search and product detail.
- Creator product publishing: title, description, category, USD price, promoter commission, and buyer delivery instructions.
- Creator confirmation that they own or have distribution rights to the product.
- Unique referral codes per promoter and product.
- Referral click tracking and browser attribution.
- NOWPayments stablecoin checkout using the configured NOWPayments environment.
- Signed NOWPayments IPN verification and idempotent order confirmation.
- Server-side commission calculation and creator/promoter earnings records.
- Creator and promoter earnings dashboards.
- Buyer order receipt and issue reporting; a reported order is marked on hold.

## Commission rules

Default platform commission is 15%. A creator chooses a promoter rate from 0% to 50%.

For a $20 sale with a 15% promoter rate:
- Creator: $14.00 (70%)
- Promoter: $3.00 (15%)
- SKILVRA: $3.00 (15%)

Without a promoter, the creator receives 85% and SKILVRA receives 15%. Calculations are rounded in cents and the three shares always add up to the gross sale amount.

## Payment and settlement safety

- Keep NOWPAYMENTS_MODE set to sandbox while testing.
- NOWPayments payment notifications are accepted only with a valid IPN signature and matching stored invoice ID, USD amount, and order ID.
- A successful payment marks the order paid and records the earnings split.
- Automatic seller payouts are intentionally disabled. Earnings show as pending settlement; no crypto is sent to sellers by this MVP.
- Do not enable live payments until merchant eligibility, identity verification, refund handling, chargeback/dispute policy, custody, tax, and seller settlement obligations have been reviewed.
- A buyer report marks the order earnings on hold, but a full automated dispute/refund resolution workflow is not yet implemented.

## Product delivery limitations

The current MVP stores seller-provided delivery instructions or an external download URL privately on the order and reveals it only after the buyer's payment is confirmed. It does not yet upload and host product files in protected storage. Sellers must only provide links they have rights to distribute. Native protected uploads, malware scanning, versioning, and takedown/moderation tooling are future work.

## Required configuration

Use Vercel Project Settings → Environment Variables. Keep all secrets server-side and never add them to client-side VITE_ variables.

- Existing Firebase web configuration and FIREBASE_SERVICE_ACCOUNT_JSON.
- NOWPAYMENTS_API_KEY.
- NOWPAYMENTS_IPN_SECRET.
- NOWPAYMENTS_MODE=sandbox during development.
- APP_URL=https://skilvra.vercel.app (or the approved preview URL for preview testing).

Firebase Authentication must authorize the preview hostname before sign-in testing.

## API

- GET /api/marketplace — public active catalog.
- GET /api/marketplace?action=product&id=... — public product details.
- GET /api/marketplace?action=currencies — enabled stablecoin networks.
- GET /api/marketplace?action=mine — authenticated creator/promoter workspace.
- GET /api/marketplace?action=order&id=... — authenticated buyer order receipt after payment.
- POST /api/marketplace actions: create-product, create-referral, track-click, checkout, and report-order.
- POST /api/nowpayments/webhook — signed payment notification.

## Release checklist

1. Run the full test suite, TypeScript check, and Vite production build.
2. Deploy only to a preview environment and authorize its Firebase domain.
3. Test registration, email verification, product creation, referral creation, click attribution, checkout, signed IPN, duplicate IPN, order receipt, and buyer report.
4. Verify the NOWPayments account remains in sandbox and no payout worker can send creator-marketplace funds.
5. Review the legal, tax, privacy, refund, and seller verification model before live transactions.
6. Do not merge to main or promote production without explicit owner approval.

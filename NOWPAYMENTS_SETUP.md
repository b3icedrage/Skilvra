# NOWPayments integration for Skilvra

This branch replaces Whop for **service booking checkout and seller crypto payouts only**. Whop subscription checkout, membership webhooks and Starter/Pro/Studio plans remain unchanged.

## Vercel Preview environment variables

Create a separate NOWPayments sandbox account at [account-sandbox.nowpayments.io](https://account-sandbox.nowpayments.io/) and use its sandbox API key, IPN secret, email and password. Sandbox credentials are separate from live credentials. The API client defaults to the sandbox base URL unless `NOWPAYMENTS_MODE=live` is explicitly set. The sandbox API base is `https://api.sandbox.nowpayments.io/v1`.

- `APP_URL`: canonical HTTPS preview URL, without a trailing slash.
- `NOWPAYMENTS_MODE`: `sandbox` for Preview/testing (default); set `live` only in Production after legal/account eligibility is confirmed.
- `NOWPAYMENTS_API_KEY`: API key from NOWPayments.
- `NOWPAYMENTS_IPN_SECRET`: IPN secret from Payment Settings.
- `NOWPAYMENTS_EMAIL`: NOWPayments account email for payout API authentication.
- `NOWPAYMENTS_PASSWORD`: NOWPayments account password, stored only as a server secret.
- `NOWPAYMENTS_PAYOUTS_ENABLED`: keep `false` until account setup, payout permissions, 2FA policy and a low-value test payout are verified; then set `true`.
- `CRON_SECRET`: branch-specific Preview secret.

Keep Firebase Admin and all Whop subscription variables. Do not remove Whop credentials needed for membership billing.

## NOWPayments dashboard

Before using live credentials, review NOWPayments' current Terms of Service. The current terms state that services are not rendered to residents or citizens of the EU, UK or US (and other listed jurisdictions). If the merchant/account owner or intended customers are covered, do not activate live payments without written confirmation from NOWPayments and appropriate legal review.

1. Complete merchant verification and add receiving wallets.
2. Enable the required stablecoin/network assets.
3. Create an API key and IPN secret.
4. Configure the IPN URL as `https://YOUR_DOMAIN/api/nowpayments/webhook`.
5. Enable Mass Payouts and complete provider checks/2FA setup.
6. Confirm the exact currency tickers are returned by `/v1/merchant/coins`. Skilvra only offers enabled cUSD/USDC/USDT variants.

## Payment and payout behavior

The backend recomputes booking pricing and the seller's active membership fee from Firestore. Buyers select a merchant-enabled stablecoin/network and receive a hosted invoice. The current invoice configuration asks the buyer to cover provider fees; show the provider's final checkout total before the buyer confirms. NOWPayments' published pricing distinguishes same-currency payments from fixed-rate/fee-paid-by-user payments, so confirm the merchant's exact fee schedule before launch. IPNs are verified with HMAC-SHA512, then the signed IPN's invoice ID, order ID, fiat amount and currency are matched to the stored booking before it is credited.

Sellers save a payout address and exact currency ticker in Provider Dashboard. Skilvra validates it through NOWPayments and stores it in the server-only `sellerPayoutSettings` collection, never in the public provider profile. Buyers are offered only that seller-configured currency/network for a booking; automatic cross-asset swaps are not assumed, so received and paid assets match. A five-minute scheduled worker claims verified paid bookings, calculates seller net after Starter (8%), Pro (2%) or Studio (0%) fees, estimates the crypto amount, and submits a payout.

NOWPayments payout authentication uses a short-lived JWT and its API may require a separate 2FA verification step. If 2FA is required for this merchant, complete that challenge in NOWPayments before describing payouts as fully unattended. Payout IPNs update Skilvra only after provider confirmation. Ambiguous submissions are not blindly retried.

## Test

1. Deploy `feature/nowpayments-marketplace-migration` as a Vercel Preview.
2. Configure the variables above with payouts disabled.
3. Save a test seller wallet and exact network in Provider Dashboard.
4. Create a test booking, deliver the service and approve payment.
5. Verify the hosted invoice, signed IPN and Firestore booking/event records.
6. Enable payouts only after confirming merchant balance and 2FA requirements.
7. Test a low-value payout to a wallet on the exact selected network.
8. Confirm the payout IPN changes `payoutStatus` to `paid`.

Never put NOWPayments credentials in frontend code, Firestore client documents or Git.

## Operational payout requirements

NOWPayments documents payout destination and source-IP whitelisting as enabled by default for payout requests. Vercel serverless outbound IPs may not be stable on every plan. Before enabling payouts, confirm whether your Vercel deployment has static outbound egress IPs or arrange a fixed-egress payout worker and whitelist that IP plus seller destination addresses in NOWPayments. Also confirm the account's 2FA verification flow; the integration queues and tracks payouts but does not bypass provider security challenges.

## Scheduled payout worker without Vercel Cron plan dependency

The repository includes a GitHub Actions worker that calls the protected Vercel payout endpoint every five minutes. GitHub scheduled workflows run from the repository's default branch, so this scheduler becomes active after the feature branch is reviewed and merged to the default branch. You can also use workflow_dispatch for a manual run.

After the feature is reviewed and merged, add these GitHub Actions repository secrets:
- `SKILVRA_PAYOUT_CRON_URL`: `https://YOUR_SKILVRA_DOMAIN/api/cron/nowpayments-payouts`
- `SKILVRA_CRON_SECRET`: exactly the same random value as Vercel's `CRON_SECRET`.

This avoids putting a sub-daily `crons` expression in `vercel.json`, which would prevent deployment on Vercel Hobby. GitHub Actions can be delayed during high load; monitor its run history and the NOWPayments payout dashboard.

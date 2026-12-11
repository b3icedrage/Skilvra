# SKILVRA revenue model

Status: approved product direction; implementation and Whop production authorization are still pending.

## Revenue

SKILVRA earns from optional platform services, not creator service transactions.

| Offering | Price | Intended value |
|---|---:|---|
| Free | $0/month | Basic creator profile, service listings, and Whop connection |
| Pro | $9/month | Advanced analytics, enhanced portfolio, and increased listing allowance |
| Business | $29/month | Advanced business tools, expanded profile/listing capabilities, and priority visibility |
| Featured listing | From $5 | Optional sponsored placement; price may vary by placement and duration |

No platform commission is deducted from a creator's service sale. The proposed subscription prices and featured-listing starting price are SKILVRA pricing decisions, not Whop processing fees.

## Creator service payment flow

1. A creator explicitly connects/installs the SKILVRA Whop app and authorizes the permissions requested by the app.
2. SKILVRA stores the creator's Whop account identifier and the minimum authorization metadata required to act for that installed account. Never request or store a creator's Whop password or personal API key.
3. A buyer selects a creator's service on SKILVRA.
4. SKILVRA creates a creator-owned Whop checkout/payment link or invoice using the Whop App API in the context of that creator's installed account, if the granted permissions and supported API endpoints allow it.
5. The buyer pays the creator through Whop. The creator's Whop account is the merchant/recipient for that service payment.
6. A verified Whop webhook updates the SKILVRA booking/order state. Webhook processing must be signature-verified, idempotent, and checked against the expected creator account, order metadata, amount, currency, and payment state.
7. Whop handles the creator's eligible balance and withdrawals under its own KYC, country, payout-method, refund, and dispute rules.

SKILVRA must not collect, pool, hold, transfer, or deduct a commission from creator service proceeds.

## Separate SKILVRA subscription billing

Pro and Business subscriptions are separate purchases for SKILVRA platform features. Their checkout proceeds belong to SKILVRA's own Whop business account. Subscription billing must never be confused with creator service payments.

## Featured listing billing

Featured placement is an optional SKILVRA advertising product. A creator pays SKILVRA for a defined placement and duration. The UI must label sponsored placements clearly and must not imply that payment guarantees sales or ranking outcomes.

## Implementation constraints

- Keep all work on a feature branch until reviewed; do not push changes to main or deploy production without explicit approval.
- Remove old booking-fee calculations, fee deductions, seller-transfer calls, platform-fee UI, and seller payout/retry UI from the creator-service payment path.
- Preserve booking records, delivery workflow, buyer approval, refunds/disputes visibility, and payment confirmation where compatible with the direct-to-creator Whop flow.
- Replace legacy Starter/Pro/Studio pricing with Free/Pro/Business at $0/$9/$29 per month.
- Verify current Whop App API installation, account-scoped checkout/invoice operations, required scopes, and webhook event semantics before implementing the live integration. Do not assume a generic OAuth login is equivalent to an app installation authorization.
- Do not store creator credentials. Revoke/disconnect authorization safely when a creator uninstalls or disconnects the app.
- A creator payment must fail closed if the creator has not connected an eligible Whop account or the required authorization is missing.
- Subscription and featured-listing purchases must be tested separately from creator service checkouts.

## Current implementation warning

The existing application still contains the legacy Starter/Pro/Studio tiers and booking-fee/seller-transfer concepts. This document records the approved target model; it does not claim those code paths have already been replaced.

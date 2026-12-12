# NOWPayments browser operator (feature branch)

This is a browser-assisted settlement operator for SKILVRA. It is intentionally separate from the NOWPayments payout API integration.

## What is included

- `GET /api/nowpayments/operator`: reads up to 50 `ready_manual` creator payout records.
- `POST /api/nowpayments/operator`: records a settlement only after a human supplies the payout reference and explicitly confirms the transfer is finished.
- `automation/nowpayments-browser-operator.mjs`: connects to an already-running Chromium browser over CDP, opens the NOWPayments dashboard, displays the SKILVRA payout details, and records the confirmed reference.
- It does not store NOWPayments passwords, cookies, 2FA seeds, wallet keys, or recovery phrases.
- It does not click the final payout button or claim that a transfer succeeded.

## Required configuration

Set `SKILVRA_OPERATOR_KEY` as a long random secret in the SKILVRA Vercel project environment. Use the same value only in the trusted operator runtime. Do not expose it as a `VITE_` variable or commit it.

Operator runtime variables:

- `SKILVRA_URL=https://skilvra.vercel.app`
- `SKILVRA_OPERATOR_KEY=<same secret configured in Vercel>`
- `BROWSER_CDP_ENDPOINT=<CDP endpoint for a persistent Chromium session>`
- `NOWPAYMENTS_DASHBOARD_URL=https://account.nowpayments.io/balances-and-payouts`

Install the runner dependency in the operator runtime with `npm install playwright-core`. Start Chromium with remote debugging enabled and sign in to NOWPayments manually. The runner attaches to that browser; it does not receive your account password.

## Important runtime and payout constraints

Vercel serverless functions are not a persistent desktop/browser host. The Vercel Sandbox desktop is temporary and billable, so this branch does not start one. A separate always-on browser runtime and a reachable CDP endpoint are still required to run unattended.

A browser session does not bypass NOWPayments IP allowlisting. If NOWPayments enforces its approved-IP policy for dashboard payouts, the browser runtime's outbound IP must also be accepted by NOWPayments. This project does not attempt to evade that control.

The operator is currently human-confirmed, not unattended auto-payout: verify the asset, network, destination, amount, fee, and final NOWPayments status yourself. Only then enter the payout reference and type `YES`. The API refuses to mark a payout paid without that explicit confirmation. No payment is submitted by the worker.

## Enablement checklist

1. Configure `SKILVRA_OPERATOR_KEY` in Vercel (server-side only).
2. Deploy this feature branch to a preview environment, not production.
3. Configure an always-on browser host and `BROWSER_CDP_ENDPOINT`.
4. Sign in to NOWPayments in that browser manually and complete 2FA.
5. Verify the queue contents and dashboard workflow with a small test payout before any production use.
6. Confirm NOWPayments accepts the browser host's outbound IP. Do not enable live automation until that is confirmed.

The existing API payout path remains disabled; do not set `NOWPAYMENTS_PAYOUTS_ENABLED=true` for this browser-assisted flow.

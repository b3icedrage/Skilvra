# NOWPayments browser operator and Telegram control bot

This feature branch adds a Telegram command centre and a separate browser-assisted payout operator. It does not change production.

## Telegram bot

Webhook: `POST /api/telegram/payout-bot` (routed through `api/dispatch.ts`).

Commands, restricted to the configured admin chat:
- `/status` — counts eligible and recorded payouts and shows pause state.
- `/pending` — lists up to 15 eligible payouts (booking ID, amount and payout network; no wallet address).
- `/pause` / `/resume` — writes the operator pause flag in Firestore.
- `/help` — lists commands.

The bot uses Telegram's webhook secret header and an exact admin chat ID allowlist. It never accepts payout addresses, amounts, or arbitrary transfer commands from chat. The pause flag is a control signal for a future executor; it does not stop or submit a transfer by itself.

### Telegram setup

1. Create a bot with Telegram's official BotFather and copy its token.
2. Add these as server-side Vercel environment variables on the feature-branch Preview environment:
   - `TELEGRAM_BOT_TOKEN` — BotFather token.
   - `TELEGRAM_WEBHOOK_SECRET` — random secret, 1–256 characters using Telegram's allowed characters: A-Z, a-z, 0-9, underscore, hyphen.
   - `TELEGRAM_ADMIN_CHAT_ID` — your private numeric Telegram chat ID.
3. Deploy the feature branch preview.
4. Register the webhook (replace placeholders; do not share the token):
   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -d "url=https://<PREVIEW_HOST>/api/telegram/payout-bot" \
     -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```
5. Send `/status` to your bot. Only the configured chat ID is authorized.

Do not put the bot token or webhook secret in source code, browser variables, screenshots, or chat messages. Store them only in Vercel environment secrets.

## Browser payout operator

- `GET /api/nowpayments/operator`: reads up to 50 `ready_manual` creator payout records.
- `POST /api/nowpayments/operator`: records a settlement only after a human supplies the payout reference and explicitly confirms the transfer is finished.
- `automation/nowpayments-browser-operator.mjs`: connects to an already-running Chromium browser over CDP and presents payout details.
- It does not store NOWPayments passwords, cookies, 2FA seeds, wallet keys, or recovery phrases.
- It does not click the final payout button or claim that a transfer succeeded.

Required server-side variables:
- `SKILVRA_OPERATOR_KEY` — long random secret.

Operator runtime variables:
- `SKILVRA_URL=https://skilvra.vercel.app`
- `SKILVRA_OPERATOR_KEY=<same secret configured in Vercel>`
- `BROWSER_CDP_ENDPOINT=<CDP endpoint for a persistent Chromium session>`
- `NOWPAYMENTS_DASHBOARD_URL=https://account.nowpayments.io/balances-and-payouts`

## Important runtime and payout constraints

Vercel serverless functions are not a persistent desktop/browser host. A separate persistent browser runtime and reachable CDP endpoint are required for unattended operation. We have not created a paid runtime.

A browser session does not bypass NOWPayments IP allowlisting. The browser host's outbound IP must be accepted by NOWPayments if the account enforces that policy. 2FA may also require your verification.

**Current state:** Telegram can monitor the queue and pause/resume the future executor. It does not yet execute payouts. The browser runner is human-confirmed and does not submit transfers. Do not describe this as unattended auto-payout until a persistent browser executor, accepted IP, verified UI workflow, and secure 2FA handoff are configured and tested.

The existing API payout path remains disabled; do not set `NOWPAYMENTS_PAYOUTS_ENABLED=true` for this browser-assisted flow.

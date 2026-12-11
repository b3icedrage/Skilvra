# SKILVRA website monitoring setup

## Included features

- Firebase-authenticated private workspace for each user.
- Website availability and HTTP status checks.
- Response-time measurement and consecutive-failure tracking.
- HTTPS certificate expiry inspection and rate-limited expiry warnings.
- Manual internal-link scans (up to 25 unique same-origin links per scan).
- Per-site check history, retained to the latest 100 checks.
- Email notifications for down/recovered transitions and SSL certificates with 30 days or less remaining.
- Health reports from recent measurements; Gemini-generated wording is optional.
- URL validation, public-DNS checks, redirect limits, request timeouts, and private/reserved-address blocking.
- Maximum 100 monitored websites per user.

## Vercel environment variables

The existing Firebase web configuration and Firebase Admin service-account variables are already present in the Vercel project. Do not replace or expose those credentials.

Add these values in Vercel Project Settings → Environment Variables:

| Variable | Required for | Notes |
| --- | --- | --- |
| RESEND_API_KEY | Email alerts | API key from the email provider. |
| ALERT_FROM_EMAIL | Email alerts | A sender address/domain verified with Resend. |
| GEMINI_API_KEY | AI-written reports | Google AI Studio API key. Without it, reports use deterministic measured-data summaries. |
| CRON_SECRET | Scheduled checks | Must be configured for the Production environment before the production cron can run. A Preview-only value does not authorize the Production cron. |

Keep secrets as encrypted/sensitive variables. Never put them in client-side VITE_ variables.

## Scheduling and free-tier limits

The Vercel Hobby schedule runs once per day. Each run processes up to 24 websites with the oldest checkedAt timestamp first, so a workspace with more than 24 sites rotates over several days. Users can run manual checks at any time. Internal-link scans are manual.

The cron route is /api/cron/monitor-sites. Vercel Cron runs against Production deployments; it does not make a Preview branch's cron a production schedule. Do not promote this branch until its preview is verified and the Production CRON_SECRET is configured.

## Firebase Auth

Before testing a branch preview, add its exact Vercel preview hostname to Firebase Authentication → Settings → Authorized domains if Firebase reports auth/unauthorized-domain. Keep the existing production domain authorized.

## Alert behavior

Users must enable alerts and save a recipient email in their SKILVRA workspace. Alerts are delivered only when both RESEND_API_KEY and ALERT_FROM_EMAIL are configured. SSL-expiry emails are rate-limited to at most one every seven days per site. The initial website check does not send a false recovery email.

## Reports

The report summarizes up to 30 recent check records, current response time, SSL expiry, and the most recent broken-link scan. When GEMINI_API_KEY is absent or the AI service is unavailable, the endpoint returns a deterministic report and labels it as not AI-generated.

## Release safety

All work is on feat/orvanta-platform. Production and main are intentionally untouched. Release only after the preview build, API smoke tests, Firebase authorized-domain check, email delivery test, and scheduled-cron authentication test have passed.

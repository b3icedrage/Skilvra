import crypto from 'node:crypto';

const API_BASE = 'https://api.stripe.com/v1';
export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
}
function secretKey() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('STRIPE_SECRET_KEY is not configured.');
  if (key.startsWith('sk_live_') && process.env.STRIPE_LIVE_PAYMENTS_ENABLED !== 'true') {
    throw new Error('Live Stripe requests are disabled. Configure an sk_test_ key for testing.');
  }
  return key;
}
export async function stripeRequest(path: string, params: URLSearchParams) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secretKey()}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) throw new Error(String(body.error?.message ?? `Stripe API returned HTTP ${response.status}`).slice(0, 240));
  return body;
}
export function calculateStripeSplit(grossCents: number) {
  if (!Number.isSafeInteger(grossCents) || grossCents < 100) throw new Error('Payment amount must be at least 100 cents.');
  const platformFeeCents = Math.round(grossCents * 0.15);
  return { grossCents, platformFeeCents, creatorTransferCents: grossCents - platformFeeCents };
}
export function verifyStripeWebhookSignature(rawBody: string, header: string, secret: string, nowSeconds = Math.floor(Date.now()/1000)) {
  if (!secret || !header) return false;
  const parts = header.split(',').map(x => x.trim().split('='));
  const timestamp = Number(parts.find(x => x[0] === 't')?.[1]);
  const signatures = parts.filter(x => x[0] === 'v1').map(x => x[1] ?? '');
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300 || signatures.length === 0) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return signatures.some(sig => {
    const a=Buffer.from(expected,'hex'), b=Buffer.from(sig,'hex');
    return a.length===b.length && crypto.timingSafeEqual(a,b);
  });
}
export async function createConnectedAccount(input: { email: string; country: string; userId: string }) {
  const params = new URLSearchParams({
    type: 'express', country: input.country.toUpperCase(), email: input.email,
    'capabilities[transfers][requested]': 'true',
    'capabilities[card_payments][requested]': 'true',
    'metadata[skilvra_user_id]': input.userId,
  });
  return stripeRequest('/accounts', params);
}
export async function createAccountLink(accountId: string, refreshUrl: string, returnUrl: string) {
  return stripeRequest('/account_links', new URLSearchParams({
    account: accountId, type: 'account_onboarding', refresh_url: refreshUrl, return_url: returnUrl,
  }));
}
export async function createDestinationCheckout(input: {
  bookingId: string; creatorAccountId: string; amountCents: number; currency: string;
  successUrl: string; cancelUrl: string; creatorName: string;
}) {
  const split = calculateStripeSplit(input.amountCents);
  const p = new URLSearchParams({
    mode: 'payment', success_url: input.successUrl, cancel_url: input.cancelUrl,
    'line_items[0][price_data][currency]': input.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(input.amountCents),
    'line_items[0][price_data][product_data][name]': `SKILVRA service booking — ${input.creatorName}`,
    'line_items[0][quantity]': '1',
    'payment_intent_data[application_fee_amount]': String(split.platformFeeCents),
    'payment_intent_data[transfer_data][destination]': input.creatorAccountId,
    'payment_intent_data[metadata][booking_id]': input.bookingId,
    'metadata[booking_id]': input.bookingId,
  });
  const session = await stripeRequest('/checkout/sessions', p);
  if (!session.id || !session.url) throw new Error('Stripe did not return a hosted checkout session.');
  return { id: String(session.id), url: String(session.url), ...split };
}

export async function retrieveConnectedAccount(accountId: string) {
  const response = await fetch(`${API_BASE}/accounts/${encodeURIComponent(accountId)}`, {
    headers: { Authorization: `Bearer ${secretKey()}` }, signal: AbortSignal.timeout(12000),
  });
  const body = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) throw new Error(String(body.error?.message ?? 'Unable to verify Stripe connected account.'));
  return { chargesEnabled: body.charges_enabled === true, payoutsEnabled: body.payouts_enabled === true, detailsSubmitted: body.details_submitted === true };
}

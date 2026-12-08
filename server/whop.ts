import crypto from 'node:crypto';
import {
  calculateBookingPricing,
  SUBSCRIPTION_PLANS,
  type WhopPlanId,
} from '../src/utils/marketplace.js';

export interface WhopCheckoutSession {
  checkoutId: string;
  mode: 'live' | 'sandbox';
  kind: 'booking' | 'subscription';
  checkoutUrl?: string;
  verificationToken?: string;
  status: 'requires_confirmation' | 'paid' | 'failed';
  amountCents: number;
  subtotalCents: number;
  platformFeeCents: number;
  feeRatePercent: number;
  planId?: WhopPlanId;
  membershipId?: string;
  providerId?: string;
  providerName?: string;
  createdAt: string;
}

export interface WhopWebhookHeaders {
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
}

export function isWhopSandbox(): boolean {
  return process.env.WHOP_SANDBOX?.trim().toLowerCase() === 'true';
}

export function isWhopConfigured(): boolean {
  return Boolean(process.env.WHOP_API_KEY?.trim() && process.env.WHOP_COMPANY_ID?.trim());
}

export function isWhopLiveConfigured(): boolean {
  return isWhopConfigured() && !isWhopSandbox();
}

export function verifyWhopWebhookSignature(
  rawBody: string,
  headers: WhopWebhookHeaders,
  secret: string,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  if (!secret || !headers.webhookId || !headers.webhookTimestamp || !headers.webhookSignature) {
    return { valid: false, reason: 'Missing webhook signature headers or secret' };
  }

  const tsSeconds = Number(headers.webhookTimestamp);
  if (!Number.isFinite(tsSeconds)) {
    return { valid: false, reason: 'Invalid webhook timestamp' };
  }

  // Reject replay timestamps older/newer than 5 minutes
  if (Math.abs(nowMs / 1000 - tsSeconds) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside replay tolerance window' };
  }

  const signedPayload = `${headers.webhookId}.${headers.webhookTimestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', Buffer.from(secret, 'utf8'))
    .update(signedPayload, 'utf8')
    .digest('base64');

  const signatures = headers.webhookSignature.split(' ').map((part) => part.trim());
  for (const sig of signatures) {
    const [, hash] = sig.split(',');
    if (!hash) continue;
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    const actualBuf = Buffer.from(hash, 'utf8');
    if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'Signature mismatch' };
}

export function createCheckoutVerificationToken(checkoutId: string, amountCents: number): string {
  const secret = process.env.WHOP_API_KEY?.trim();
  if (!secret) throw new Error('Whop API key is not configured');
  return crypto.createHmac('sha256', secret).update(`${checkoutId}:${amountCents}`).digest('hex');
}

export function verifyCheckoutVerificationToken(
  checkoutId: string,
  amountCents: number,
  token: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(token)) return false;
  const expected = createCheckoutVerificationToken(checkoutId, amountCents);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(token, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function getWhopApiBaseUrl(): string {
  return isWhopSandbox()
    ? 'https://sandbox-api.whop.com/api/v1'
    : 'https://api.whop.com/api/v1';
}

const productCache = new Map<string, string>();
const variantCache = new Map<string, string>();

async function ensureWhopProductId(apiKey: string, companyId: string): Promise<string> {
  const cached = productCache.get(companyId);
  if (cached) return cached;

  const baseUrl = getWhopApiBaseUrl();
  // Try listing existing products first so we avoid duplicates across requests
  const listRes = await fetch(
    `${baseUrl}/products?account_id=${encodeURIComponent(companyId)}&first=10`,
    {
      headers: { Authorization: `Bearer ${apiKey}` },
    }
  );
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      data?: Array<{ id?: string; title?: string }>;
    };
    const existing =
      listData.data?.find((p) => p.title === 'Guildwork Marketplace Services') ??
      listData.data?.[0];
    if (existing?.id) {
      productCache.set(companyId, existing.id);
      return existing.id;
    }
  }

  const createRes = await fetch(`${baseUrl}/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      account_id: companyId,
      title: 'Guildwork Marketplace Services',
      description: 'On-demand online and in-person specialist bookings and memberships.',
    }),
  });

  if (!createRes.ok) {
    const errBody = await createRes.text().catch(() => '');
    throw new Error(
      `Whop product creation failed (${createRes.status}): ${errBody.slice(0, 220) || createRes.statusText}`
    );
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error('Whop product response did not include a product ID');
  }
  productCache.set(companyId, created.id);
  return created.id;
}

async function ensureWhopVariantId(params: {
  apiKey: string;
  companyId: string;
  cacheKey: string;
  billingType: 'one_time' | 'renewal';
  initialPriceDollars: number;
  renewalPriceDollars?: number;
  billingPeriodDays?: number;
  title?: string;
}): Promise<string> {
  const cached = variantCache.get(params.cacheKey);
  if (cached) return cached;

  const productId = await ensureWhopProductId(params.apiKey, params.companyId);
  const baseUrl = getWhopApiBaseUrl();

  const body: Record<string, unknown> = {
    account_id: params.companyId,
    product_id: productId,
    billing_type: params.billingType,
    initial_price: params.initialPriceDollars,
    currency: 'usd',
  };
  if (params.title) {
    body.title = params.title;
  }
  if (params.billingType === 'renewal') {
    body.renewal_price = params.renewalPriceDollars ?? params.initialPriceDollars;
    body.billing_period = params.billingPeriodDays ?? 30;
  }

  // Try modern /variants endpoint first, falling back to /plans if the API key pins an older schema
  let res = await fetch(`${baseUrl}/variants`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (res.status === 404) {
    res = await fetch(`${baseUrl}/plans`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        company_id: params.companyId,
        product_id: productId,
        plan_type: params.billingType,
        initial_price: params.initialPriceDollars,
        ...(params.billingType === 'renewal'
          ? {
              renewal_price: params.renewalPriceDollars ?? params.initialPriceDollars,
              billing_period: params.billingPeriodDays ?? 30,
            }
          : {}),
        currency: 'usd',
      }),
    });
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(
      `Whop variant creation failed (${res.status}): ${errBody.slice(0, 220) || res.statusText}`
    );
  }

  const created = (await res.json()) as { id?: string };
  if (!created.id) {
    throw new Error('Whop variant response did not include a plan ID');
  }
  variantCache.set(params.cacheKey, created.id);
  return created.id;
}

export function buildBookingCheckoutPayload(params: {
  companyId: string;
  bookingPlanId: string;
  providerId: string;
  providerName: string;
  totalCents: number;
  redirectUrl: string;
}): Record<string, unknown> {
  return {
    account_id: params.companyId,
    variant_id: params.bookingPlanId,
    redirect_url: params.redirectUrl,
    mode: 'payment',
    metadata: {
      provider_id: params.providerId,
      provider_name: params.providerName,
      total_cents: String(params.totalCents),
    },
  };
}

export function buildSubscriptionCheckoutPayload(params: {
  companyId: string;
  planId: WhopPlanId;
  userId: string;
  monthlyPriceCents: number;
  redirectUrl: string;
}): Record<string, unknown> {
  const plan = SUBSCRIPTION_PLANS[params.planId];
  return {
    account_id: params.companyId,
    redirect_url: params.redirectUrl,
    metadata: {
      user_id: params.userId,
      plan_id: params.planId,
    },
    // Whop can create the recurring variant directly with the checkout configuration.
    // initial_price must be zero so the first month is not charged twice.
    variant: {
      title: `Getrich1 ${plan.name}`,
      currency: 'usd',
      billing_type: 'renewal',
      initial_price: 0,
      renewal_price: Number((params.monthlyPriceCents / 100).toFixed(2)),
      billing_period: 30,
    },
  };
}

export async function createWhopBookingCheckout(params: {
  providerId: string;
  providerName: string;
  hourlyRate: number;
  durationHours: number;
  clientPlanId: WhopPlanId;
  redirectUrl: string;
}): Promise<WhopCheckoutSession> {
  const pricing = calculateBookingPricing(
    params.hourlyRate,
    params.durationHours,
    params.clientPlanId
  );

  const apiKey = process.env.WHOP_API_KEY?.trim();
  const companyId = process.env.WHOP_COMPANY_ID?.trim();
  let bookingPlanId = process.env.WHOP_BOOKING_PLAN_ID?.trim();

  if (apiKey && companyId) {
    if (!bookingPlanId) {
      bookingPlanId = await ensureWhopVariantId({
        apiKey,
        companyId,
        cacheKey: `booking:${companyId}:${pricing.totalCents}`,
        billingType: 'one_time',
        initialPriceDollars: Number((pricing.totalCents / 100).toFixed(2)),
        title: `Booking (${pricing.totalCents} cents)`,
      });
    }

    const response = await fetch(`${getWhopApiBaseUrl()}/checkout_configurations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        buildBookingCheckoutPayload({
          companyId,
          bookingPlanId,
          providerId: params.providerId,
          providerName: params.providerName,
          totalCents: pricing.totalCents,
          redirectUrl: params.redirectUrl,
        })
      ),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Whop checkout creation failed (${response.status}): ${errBody.slice(0, 220) || response.statusText}`
      );
    }

    const data = (await response.json()) as {
      id?: string;
      purchase_url?: string;
    };
    if (!data.id) {
      throw new Error('Whop checkout response did not include a session ID');
    }

    const safeCheckoutUrl =
      typeof data.purchase_url === 'string' && data.purchase_url.startsWith('https://')
        ? data.purchase_url
        : undefined;

    return {
      checkoutId: data.id,
      mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
      kind: 'booking',
      checkoutUrl: safeCheckoutUrl,
      verificationToken: createCheckoutVerificationToken(data.id, pricing.totalCents),
      status: 'requires_confirmation',
      amountCents: pricing.totalCents,
      subtotalCents: pricing.subtotalCents,
      platformFeeCents: pricing.platformFeeCents,
      feeRatePercent: pricing.feeRatePercent,
      providerId: params.providerId,
      providerName: params.providerName,
      createdAt: new Date().toISOString(),
    };
  }

  const checkoutId = `chk_whop_${crypto.randomBytes(8).toString('hex')}`;
  return {
    checkoutId,
    mode: 'sandbox',
    kind: 'booking',
    status: 'requires_confirmation',
    amountCents: pricing.totalCents,
    subtotalCents: pricing.subtotalCents,
    platformFeeCents: pricing.platformFeeCents,
    feeRatePercent: pricing.feeRatePercent,
    providerId: params.providerId,
    providerName: params.providerName,
    createdAt: new Date().toISOString(),
  };
}

export async function createWhopDeliveryCheckout(params: {
  bookingId: string;
  clientId: string;
  providerId: string;
  providerName: string;
  totalCents: number;
  redirectUrl: string;
}): Promise<WhopCheckoutSession> {
  const apiKey = process.env.WHOP_API_KEY?.trim();
  const companyId = process.env.WHOP_COMPANY_ID?.trim();
  if (!apiKey || !companyId) throw new Error('Whop live checkout is not configured.');

  const variantId = await ensureWhopVariantId({
    apiKey,
    companyId,
    cacheKey: `delivery:${companyId}:${params.totalCents}`,
    billingType: 'one_time',
    initialPriceDollars: Number((params.totalCents / 100).toFixed(2)),
    title: 'Getrich1 completed service',
  });
  const response = await fetch(`${getWhopApiBaseUrl()}/checkout_configurations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Api-Version-Date': '2026-12-04',
    },
    body: JSON.stringify({
      account_id: companyId,
      variant_id: variantId,
      redirect_url: params.redirectUrl,
      mode: 'payment',
      metadata: {
        booking_id: params.bookingId,
        client_id: params.clientId,
        provider_id: params.providerId,
        provider_name: params.providerName,
      },
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Whop checkout creation failed (${response.status}): ${detail.slice(0, 200)}`);
  }
  const data = await response.json() as { id?: string; purchase_url?: string };
  if (!data.id || !data.purchase_url?.startsWith('https://')) {
    throw new Error('Whop did not return a valid checkout URL.');
  }
  return {
    checkoutId: data.id,
    mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
    kind: 'booking',
    checkoutUrl: data.purchase_url,
    verificationToken: createCheckoutVerificationToken(data.id, params.totalCents),
    status: 'requires_confirmation',
    amountCents: params.totalCents,
    subtotalCents: params.totalCents,
    platformFeeCents: 0,
    feeRatePercent: 0,
    providerId: params.providerId,
    providerName: params.providerName,
    createdAt: new Date().toISOString(),
  };
}

export async function createWhopSubscriptionCheckout(params: {
  planId: WhopPlanId;
  userId: string;
  redirectUrl: string;
}): Promise<WhopCheckoutSession> {
  const plan = SUBSCRIPTION_PLANS[params.planId] ?? SUBSCRIPTION_PLANS.starter;
  const membershipId = `mem_whop_${crypto.randomBytes(7).toString('hex')}`;

  if (params.planId === 'starter') {
    return {
      checkoutId: `chk_whop_free_${crypto.randomBytes(6).toString('hex')}`,
      mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
      kind: 'subscription',
      status: 'paid',
      amountCents: 0,
      subtotalCents: 0,
      platformFeeCents: 0,
      feeRatePercent: plan.bookingFeePercent,
      planId: 'starter',
      membershipId,
      createdAt: new Date().toISOString(),
    };
  }

  const apiKey = process.env.WHOP_API_KEY?.trim();
  const companyId = process.env.WHOP_COMPANY_ID?.trim();

  if (apiKey && companyId) {
    // Renewal plans must be attached to a Whop product. Create/reuse the
    // marketplace product and recurring variant before creating checkout.
    const variantId = await ensureWhopVariantId({
      apiKey,
      companyId,
      cacheKey: `subscription:${companyId}:${params.planId}`,
      billingType: 'renewal',
      // Charge the first month at checkout; renewal_price applies to later cycles.
      initialPriceDollars: Number((plan.monthlyPriceCents / 100).toFixed(2)),
      renewalPriceDollars: Number((plan.monthlyPriceCents / 100).toFixed(2)),
      billingPeriodDays: 30,
      title: `Getrich1 ${plan.name}`,
    });

    const response = await fetch(`${getWhopApiBaseUrl()}/checkout_configurations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Api-Version-Date': '2026-12-04',
        'Idempotency-Key': `getrich1-sub-${params.planId}-${crypto.randomUUID()}`,
      },
      body: JSON.stringify({
        account_id: companyId,
        variant_id: variantId,
        redirect_url: params.redirectUrl,
        mode: 'payment',
        metadata: {
          user_id: params.userId,
          plan_id: params.planId,
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Whop subscription checkout failed (${response.status}): ${errBody.slice(0, 300) || response.statusText}`
      );
    }

    const data = (await response.json()) as {
      id?: string;
      purchase_url?: string;
    };
    if (!data.id || !data.purchase_url?.startsWith('https://')) {
      throw new Error('Whop did not return a valid subscription checkout URL.');
    }

    return {
      checkoutId: data.id,
      mode: isWhopLiveConfigured() ? 'live' : 'sandbox',
      kind: 'subscription',
      checkoutUrl: data.purchase_url,
      status: 'requires_confirmation',
      amountCents: plan.monthlyPriceCents,
      subtotalCents: plan.monthlyPriceCents,
      platformFeeCents: 0,
      feeRatePercent: plan.bookingFeePercent,
      planId: params.planId,
      membershipId,
      createdAt: new Date().toISOString(),
    };
  }

  return {
    checkoutId: `chk_whop_sub_${crypto.randomBytes(7).toString('hex')}`,
    mode: 'sandbox',
    kind: 'subscription',
    status: 'requires_confirmation',
    amountCents: plan.monthlyPriceCents,
    subtotalCents: plan.monthlyPriceCents,
    platformFeeCents: 0,
    feeRatePercent: plan.bookingFeePercent,
    planId: params.planId,
    membershipId,
    createdAt: new Date().toISOString(),
  };
}

export async function performWhopMembershipAction(
  membershipId: string,
  action: 'cancel' | 'pause' | 'resume'
): Promise<{ status: 'active' | 'paused' | 'cancelled'; syncedWithWhopApi: boolean }> {
  const apiKey = process.env.WHOP_API_KEY?.trim();

  if (apiKey && membershipId.startsWith('mem_') && !membershipId.startsWith('mem_whop_')) {
    const baseUrl = getWhopApiBaseUrl();
    const endpoint =
      action === 'cancel'
        ? `${baseUrl}/memberships/${encodeURIComponent(membershipId)}/cancel`
        : action === 'pause'
          ? `${baseUrl}/memberships/${encodeURIComponent(membershipId)}/pause`
          : `${baseUrl}/memberships/${encodeURIComponent(membershipId)}/resume`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Whop membership ${action} failed (${res.status}): ${errBody.slice(0, 200) || res.statusText}`
      );
    }
    return {
      status: action === 'cancel' ? 'cancelled' : action === 'pause' ? 'paused' : 'active',
      syncedWithWhopApi: true,
    };
  }

  return {
    status: action === 'cancel' ? 'cancelled' : action === 'pause' ? 'paused' : 'active',
    syncedWithWhopApi: false,
  };
}

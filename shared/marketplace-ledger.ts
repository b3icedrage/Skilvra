export interface MarketplaceSplit {
  buyerChargeCents: number;
  platformFeeCents: number;
  sellerNetCents: number;
}

export function calculateMarketplaceSplit(
  subtotalCents: number,
  feeRatePercent: number
): MarketplaceSplit {
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) {
    throw new Error('Booking subtotal must be a positive integer number of cents.');
  }
  if (!Number.isFinite(feeRatePercent) || feeRatePercent < 0 || feeRatePercent > 100) {
    throw new Error('Platform fee rate must be between 0 and 100 percent.');
  }
  const platformFeeCents = Math.round((subtotalCents * feeRatePercent) / 100);
  return {
    buyerChargeCents: subtotalCents,
    platformFeeCents,
    sellerNetCents: subtotalCents - platformFeeCents,
  };
}

export function calculateSellerNetCents(
  subtotalCents: number,
  platformFeeCents: number
): number {
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0 ||
      !Number.isSafeInteger(platformFeeCents) || platformFeeCents < 0 ||
      platformFeeCents > subtotalCents) {
    throw new Error('Booking ledger amounts are invalid; no seller transfer may be created.');
  }
  return subtotalCents - platformFeeCents;
}

export type PayoutSettlementStatus = 'processing' | 'paid' | 'failed';

export function resolvePayoutSettlementStatus(
  eventType: string,
  transferStatus: string | undefined
): PayoutSettlementStatus {
  if (eventType === 'transfer.completed' && transferStatus === 'succeeded') return 'paid';
  if (eventType === 'transfer.failed' || transferStatus === 'failed') return 'failed';
  return 'processing';
}

export interface WithdrawalValidation {
  valid: boolean;
  reason?: string;
}

export function validateWithdrawalRequest(
  availableBalanceCents: number,
  requestedAmountCents: number
): WithdrawalValidation {
  if (!Number.isSafeInteger(availableBalanceCents) || availableBalanceCents < 0) {
    return { valid: false, reason: 'Available balance is invalid.' };
  }
  if (!Number.isSafeInteger(requestedAmountCents) || requestedAmountCents <= 0) {
    return { valid: false, reason: 'Enter a withdrawal amount greater than zero.' };
  }
  if (requestedAmountCents > availableBalanceCents) {
    return { valid: false, reason: 'Withdrawal amount exceeds the available seller balance.' };
  }
  return { valid: true };
}


export type SellerPlanId = 'starter' | 'pro' | 'studio';

/** Resolve the seller's paid tier only while its membership is active and in-period. */
export function resolveActiveSellerPlan(
  subscription: { planId?: unknown; status?: unknown; currentPeriodEnd?: unknown } | null | undefined,
  nowMs: number = Date.now()
): SellerPlanId {
  if (!subscription || subscription.status !== 'active') return 'starter';
  const rawEnd = subscription.currentPeriodEnd as any;
  const endValue = rawEnd && typeof rawEnd.toDate === 'function'
    ? rawEnd.toDate()
    : rawEnd;
  const endMs = endValue instanceof Date ? endValue.getTime() : Date.parse(String(endValue ?? ''));
  if (!Number.isFinite(endMs) || endMs <= nowMs) return 'starter';
  return subscription.planId === 'pro' || subscription.planId === 'studio'
    ? subscription.planId
    : 'starter';
}

export type MarketplaceSplit = {
  grossCents: number;
  platformFeeCents: number;
  promoterCommissionCents: number;
  creatorEarningsCents: number;
  platformRatePercent: number;
  promoterRatePercent: number;
};

export function calculateCreatorMarketplaceSplit(
  grossCents: number,
  promoterRatePercent = 0,
  platformRatePercent = 15,
): MarketplaceSplit {
  if (!Number.isSafeInteger(grossCents) || grossCents < 100 || grossCents > 5_000_000) {
    throw new Error('Product price must be between $1 and $50,000.');
  }
  if (!Number.isFinite(promoterRatePercent) || promoterRatePercent < 0 || promoterRatePercent > 50) {
    throw new Error('Promoter commission must be between 0% and 50%.');
  }
  if (!Number.isFinite(platformRatePercent) || platformRatePercent < 5 || platformRatePercent > 25) {
    throw new Error('Platform commission must be between 5% and 25%.');
  }
  if (promoterRatePercent + platformRatePercent > 75) {
    throw new Error('Combined commissions cannot exceed 75%.');
  }
  const platformFeeCents = Math.round(grossCents * platformRatePercent / 100);
  const promoterCommissionCents = Math.round(grossCents * promoterRatePercent / 100);
  return {
    grossCents,
    platformFeeCents,
    promoterCommissionCents,
    creatorEarningsCents: grossCents - platformFeeCents - promoterCommissionCents,
    platformRatePercent,
    promoterRatePercent,
  };
}

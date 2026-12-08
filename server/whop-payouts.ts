/**
 * Seller payouts are sandbox-only by default. Production payout sessions and
 * seller accounts require an explicit server-side opt-in after verification.
 */
export function isWhopPayoutLiveEnabled(): boolean {
  return process.env.WHOP_PAYOUTS_LIVE_ENABLED?.trim().toLowerCase() === 'true' &&
    process.env.WHOP_SANDBOX?.trim().toLowerCase() !== 'true';
}

export function isWhopPayoutSandbox(): boolean {
  return !isWhopPayoutLiveEnabled();
}

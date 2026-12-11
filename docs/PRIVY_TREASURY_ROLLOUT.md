# Skilvra Privy treasury rollout

This integration is isolated behind the `feat/privy-automated-treasury` branch. It does not replace NOWPayments, change production, or initiate blockchain transfers.

## Initial network directory

- Ethereum mainnet (EVM)
- Base
- Polygon
- Arbitrum One
- Optimism
- Solana mainnet
- Bitcoin mainnet (SegWit wallet family)

The directory is not a claim that every asset or transfer method is ready. A chain must have a verified token/program configuration, a treasury wallet, a Privy policy, address validation, fee funding and successful test transactions before it can be enabled for payouts.

## Required server-only Vercel environment variables

- `PRIVY_APP_ID`
- `PRIVY_APP_SECRET`
- `PRIVY_AUTHORIZATION_PRIVATE_KEY`
- `PRIVY_POLICY_IDS` (policy identifiers approved for each supported wallet/network)
- `PRIVY_TREASURY_ENABLED` (must remain `false` until the complete rollout is verified)

Never use a `VITE_` prefix for these values. Never commit secrets, seed phrases, authorization private keys, or wallet recovery material.

## Safety gates before automated payouts

1. Create treasury wallets with restrictive policies attached at creation.
2. Keep the existing buyer delivery approval and five-hour review logic.
3. Validate chain, token contract/mint, address, amount and decimal precision.
4. Use a unique payout idempotency key and persist the request before broadcast.
5. Check available token balance and native gas balance.
6. Reconcile broadcast and confirmation state through verified provider events or chain reads.
7. Enforce per-transaction and daily limits plus a recipient allowlist.
8. Test on testnets and with low-value transfers before any production funds are enabled.

## Current implementation status

The network directory and authenticated configuration-status endpoint are scaffolding only. No Privy wallet is created and no transfer is sent by this branch yet. Bitcoin signing/broadcast and Solana token-account flows require their own chain-specific implementation and tests; do not treat them as equivalent to EVM ERC-20 transfers.

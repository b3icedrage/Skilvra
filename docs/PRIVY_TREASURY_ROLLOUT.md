# Skilvra Privy treasury rollout

This integration is isolated behind `feat/privy-automated-treasury`. It does not replace NOWPayments, change production, or initiate blockchain transfers.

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
- `PRIVY_NETWORK_CONFIG_JSON` — per-network wallet ID, policy ID and supported asset metadata
- `PRIVY_TREASURY_ENABLED` — must remain `false` until the complete rollout is verified

Never use a `VITE_` prefix for these values. Never commit secrets, seed phrases, authorization private keys, or wallet recovery material.

### Network configuration format

Set `PRIVY_NETWORK_CONFIG_JSON` as a single JSON object in Vercel Preview environment variables. Only include real wallet IDs, policy IDs and token addresses/mints after creating and verifying them in Privy.

```json
{
  "ethereum": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "0xTokenContractAddress", "decimals": 6 }]
  },
  "base": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "0xTokenContractAddress", "decimals": 6 }]
  },
  "polygon": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "0xTokenContractAddress", "decimals": 6 }]
  },
  "arbitrum": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "0xTokenContractAddress", "decimals": 6 }]
  },
  "optimism": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "0xTokenContractAddress", "decimals": 6 }]
  },
  "solana": {
    "walletId": "privy-wallet-id",
    "policyId": "privy-policy-id",
    "assets": [{ "symbol": "USDC", "address": "TokenMintAddress", "decimals": 6 }]
  }
}
```

This is an illustrative schema, not a set of valid token addresses. Do not copy the placeholder values. Bitcoin is listed separately because UTXO/SegWit transactions need their own validated asset and signing flow; it is not configured by the EVM/Solana asset schema.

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

The network directory now reads per-network wallet IDs, policy IDs and validated asset metadata from `PRIVY_NETWORK_CONFIG_JSON`, and reports setup readiness. This is configuration visibility only: no Privy wallet is created and no transfer is sent by this branch yet. Bitcoin signing/broadcast and Solana token-account flows require their own chain-specific implementation and tests. EVM transfers also remain disabled until a tested server-side signing adapter, idempotency and confirmation handling are in place.

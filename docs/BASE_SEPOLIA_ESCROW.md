# Oryveka USDC escrow — Base Sepolia

## Safety status

- Test network only: Base Sepolia, chain ID 84532.
- Live deposits: disabled.
- No mainnet deployment script is provided.
- No private key is committed. Deployment uses a local environment variable.
- The contract is non-upgradeable and has an immutable arbiter and fee recipient.
- The arbiter can resolve a dispute by assigning 0–100% of the gross escrow to the seller; platform fee is deducted only from the seller's gross share.
- The buyer can reclaim funds only before seller acceptance. Once accepted, a dispute must be resolved by the arbiter.
- There is no automatic timeout release. This avoids releasing funds merely because a buyer or seller was offline.

## Token

Circle's Base Sepolia USDC test token:
`0x036CbD53842c5426634e7929541eC2318f3dCF7e` (6 decimals).

Always verify the token address against Circle's canonical contract-address documentation before deployment. Testnet tokens have no monetary value.

## Deploy

1. Install dependencies.
2. Set `BASE_SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `ESCROW_ARBITER_ADDRESS`, `ESCROW_FEE_RECIPIENT`, and optionally `ESCROW_FEE_BPS` in a local, untracked `.env`.
3. Fund the deployer with Base Sepolia ETH for gas.
4. Run `npm run escrow:compile`.
5. Run `npm run escrow:deploy:base-sepolia`.
6. Verify the published contract source on BaseScan before connecting the test UI.

Never put a wallet seed phrase or private key in GitHub, Vercel client variables, Firebase, or a chat message.

## Flow

Buyer approves USDC to the escrow contract and calls `createAndFund(bookingId, seller, amount)`. Seller calls `accept`, then `markDelivered`. Buyer calls `release` after confirming delivery. Buyer or seller can raise a dispute after acceptance; only the configured arbiter can resolve it. Funds are paid directly to the parties' wallets.

This contract is a testnet prototype, not an audited production escrow, trust account, or guarantee of legal compliance. It does not yet synchronize on-chain events with Firestore bookings. That integration must be added and tested before any production use.

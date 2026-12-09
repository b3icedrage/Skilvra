# BNB Smart Chain mainnet payment launch gate

## Intended customer experience

Skilvra will accept USDT on BNB Smart Chain (chain ID 56) from compatible EVM wallets. The frontend supports injected EIP-1193 wallets discovered through EIP-6963 (including compatible MetaMask, Binance Web3 Wallet and Trust Wallet browsers) and an optional WalletConnect v2 connection for external mobile wallet apps. WalletConnect remains disabled until `VITE_WALLETCONNECT_PROJECT_ID` is configured with a real Reown project ID and the deployed domains are allowlisted in Reown Cloud.

## Pinned asset and treasury

- Chain: BNB Smart Chain mainnet, chain ID 56.
- Token: USDT / Binance-Peg BSC-USD, 18 decimals.
- Token contract: `0x55d398326f99059fF775485246999027B3197955`.
- Skilvra fee recipient: `0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58`.
- Starter fee: 800 bps (8%); Pro: 200 bps (2%); Studio: 0 bps.

Token contract details should be independently rechecked on BscScan and against a second trusted source before deployment. The contract pins both token and fee recipient so the deployer cannot accidentally choose a lookalike token or redirect treasury fees.

## Critical launch blockers

This source code is NOT a live payment integration and must not be used for real payments yet.

1. Backend routes exist at `/api/crypto/seller-wallet`, `/api/crypto/booking-payment-intent`, and `/api/crypto/verify-booking-payment`. They support signed seller-wallet ownership proof, server-calculated booking pricing, on-chain seller-fee synchronization, and receipt/event verification. They remain disabled until `BSC_MAINNET_PAYMENT_CONTRACT_ADDRESS` is configured.
2. Seller wallet verification UI and a separate delivered-booking crypto checkout UI are connected to those routes. Buyers connect an injected wallet, review the server quote, approve the exact token allowance, submit payment, and wait for server receipt verification. Existing Whop checkout remains available.
3. WalletConnect adapter is implemented but gated. Create a project in Reown Cloud, allowlist the exact Skilvra production and preview origins, and set `VITE_WALLETCONNECT_PROJECT_ID` in the Vercel environments that should offer external-wallet connections. Without this public project ID, the external-wallet button stays disabled; injected wallet browsers continue to work. Test Android deep-link return flows across MetaMask, Binance Web3 Wallet and Trust Wallet before enabling broadly.
4. Validate the full booking lifecycle and confirm every seller profile document is keyed consistently with the authenticated seller UID.
5. Run unit, integration, failure, replay, concurrency, wrong-chain, RPC-failure, expiry, and BSC mainnet-fork tests. Obtain independent smart-contract security review before deployment.
6. Deploy from a dedicated hardware-backed or multisig-controlled owner account. Never put a private key in GitHub, Vercel client variables, or chat.
7. Configure each seller wallet's on-chain fee to match the active plan: Starter 800 bps, Pro 200 bps, Studio 0 bps. Checkout blocks if the on-chain fee differs.
8. Verify and publish the deployed contract address and ABI. Enable production checkout only after all checks and review pass.

The mainnet contract enforces `validUntil` on-chain so an expired server quote cannot be used for a new payment.
 
## Payment risk

This is direct non-custodial split settlement, not escrow. A confirmed blockchain transfer is generally irreversible. Skilvra cannot claw back a payment or guarantee a refund from this contract. Buyer confirmation must be explicit and show the exact seller, gross amount, seller net, fee, token, and network before the wallet prompt.

A wallet connection does not remove KYC requirements that may be imposed by exchanges, wallet providers, payment partners, or applicable law.


## Backend configuration

- `BSC_MAINNET_RPC_URL`: BNB Smart Chain mainnet RPC endpoint (server-only).
- `BSC_MAINNET_PAYMENT_CONTRACT_ADDRESS`: deployed Skilvra payment splitter address. Leave unset to keep crypto checkout disabled.

The payment intent quotes 18-decimal BSC-USD on a 1:1 USD peg assumption. Display the exact USDT amount to the buyer and revalidate the token/peg and contract on-chain before launch.


The mainnet contract now checks `validUntil` on-chain so a stale frontend quote cannot be used after its server intent expires. Recompile, test, and deploy the exact reviewed contract source before enabling checkout.

## WalletConnect setup

1. Create a Reown project and copy its public project ID (never a wallet private key or recovery phrase).
2. Add the exact production and preview origins in the project's allowed domains.
3. Set `VITE_WALLETCONNECT_PROJECT_ID` in Vercel for the intended environments and redeploy the preview.
4. Confirm the external-wallet connection opens the selected wallet, returns to Skilvra, stays on BNB Smart Chain (56), and can complete a testnet payment before any mainnet use.
5. Reown project IDs are public identifiers; do not store wallet secrets in Vercel or GitHub.

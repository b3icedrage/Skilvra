# BNB Smart Chain mainnet payment launch gate

## Intended customer experience

Skilvra will accept USDT on BNB Smart Chain (chain ID 56) from compatible EVM wallets. The frontend uses EIP-6963 discovery and EIP-1193 requests, so injected wallets such as MetaMask, Binance Web3 Wallet and Trust Wallet can connect without separate vendor SDKs. WalletConnect is not included in this first adapter; it requires a WalletConnect project ID and separate integration.

## Pinned asset and treasury

- Chain: BNB Smart Chain mainnet, chain ID 56.
- Token: USDT / Binance-Peg BSC-USD, 18 decimals.
- Token contract: `0x55d398326f99059fF775485246999027B3197955`.
- Skilvra fee recipient: `0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58`.
- Starter fee: 800 bps (8%); Pro: 200 bps (2%); Studio: 0 bps.

Token contract details should be independently rechecked on BscScan and against a second trusted source before deployment. The contract pins both token and fee recipient so the deployer cannot accidentally choose a lookalike token or redirect treasury fees.

## Critical launch blockers

This source code is NOT a live payment integration and must not be deployed or used for real payments yet.

1. The current marketplace request/offer UI does not yet have a complete accepted-offer, seller-wallet verification, delivered-work, and buyer-approval state machine for these crypto requests.
2. The app must create a server-authorized payment intent that binds the Firebase buyer, accepted offer, seller wallet, amount, plan fee, and unique work ID. Do not accept seller, amount, or work ID as trusted client values.
3. Add a server-side BSC receipt verifier. It must independently fetch the receipt and verify chain ID 56, success status, configured payment-contract address, WorkPaid event, buyer, seller, work ID, gross amount, seller net, treasury fee, and fee tier. Client-provided transaction hashes are never proof by themselves.
4. Record transaction hashes idempotently in Firestore and prevent a second payment intent or payment for the same work.
5. Build and run unit, integration, failure, replay, and mainnet fork tests. Obtain independent smart-contract security review before deployment.
7. Deploy from a dedicated hardware-backed or multisig-controlled owner account. Never put a private key in GitHub, Vercel client variables, or chat.
7. Verify and publish the deployed contract address and ABI, then enable the payment UI only after all above checks pass.

## Payment risk

This is direct non-custodial split settlement, not escrow. A confirmed blockchain transfer is generally irreversible. Skilvra cannot claw back a payment or guarantee a refund from this contract. Buyer confirmation must be explicit and show the exact seller, gross amount, seller net, fee, token, and network before the wallet prompt.

A wallet connection does not remove KYC requirements that may be imposed by exchanges, wallet providers, payment partners, or applicable law.
\n\n## Backend configuration\n\n- `BSC_MAINNET_RPC_URL`: BNB Smart Chain mainnet RPC endpoint (server-only).\n- `BSC_MAINNET_PAYMENT_CONTRACT_ADDRESS`: deployed Skilvra payment splitter address. Leave unset to keep crypto checkout disabled.\n\nThe payment intent quotes 18-decimal BSC-USD on a 1:1 USD peg assumption. Display the exact USDT amount to the buyer and revalidate the token/peg and contract on-chain before launch.\n\n\nThe mainnet contract now checks `validUntil` on-chain so a stale frontend quote cannot be used after its server intent expires. Recompile, test, and deploy the exact reviewed contract source before enabling checkout.\n
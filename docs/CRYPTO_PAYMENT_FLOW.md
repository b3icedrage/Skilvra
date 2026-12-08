# Skilvra crypto payment flow

Skilvra's intended buyer-request flow is:

1. Buyer posts a request.
2. Seller submits an offer.
3. Buyer accepts an offer, fixing the seller, amount, and work ID.
4. Seller performs the work and marks it delivered.
5. Buyer reviews the deliverable and explicitly approves it.
6. Buyer connects MetaMask or Binance Web3 Wallet on BNB Smart Chain.
7. Buyer approves USDT allowance and confirms the on-chain payment.
8. Skilvra verifies the transaction receipt, chain, token contract, payment contract event, work ID, buyer, seller, amount, and fee split before marking the work paid.

The current BNB testnet contract implements step 7's atomic token split and duplicate-work protection. The app lifecycle, wallet verification, and on-chain receipt reconciliation remain to be integrated. Never infer payment success from a client-submitted transaction hash alone.

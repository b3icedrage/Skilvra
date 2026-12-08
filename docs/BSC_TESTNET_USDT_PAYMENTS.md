# Skilvra USDT payments — BNB Smart Chain testnet

## Current safety status

- This implementation is testnet-only. The contract constructor accepts chain ID 97 (BNB Smart Chain testnet) and 84532 solely for the repository's existing local Hardhat test network.
- The deployment script refuses every network except BNB Smart Chain testnet (chain ID 97).
- No mainnet deployment script or mainnet token address is included.
- The contract does not custody or escrow funds. After the seller marks a job delivered and the buyer reviews and approves it in Skilvra, the buyer approves USDT spending and calls `payAfterApproval`. The contract atomically transfers the seller's net amount and the platform fee directly from the buyer.
- Payments cannot be reversed by the contract once confirmed. This is not escrow, a refund guarantee, or dispute resolution.
- The fee recipient is immutable and set to the Skilvra treasury wallet supplied by the owner at deployment: `0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58`.
- The contract owner manages each seller's plan fee: Starter 800 bps (8%), Pro 200 bps (2%), Studio 0 bps. The owner key is an administrative trust point and should be protected, ideally migrated to a multisig before production.

## Deploying to testnet

1. Obtain a BNB Chain testnet RPC URL and testnet BNB for gas from official BNB Chain developer resources.
2. Verify the official BNB Chain testnet USDT test-token contract address independently. Do not trust a token merely because its symbol says USDT; token symbols can be spoofed.
3. Set these server/local environment variables in an untracked `.env` file:
   - `BSC_TESTNET_RPC_URL`
   - `DEPLOYER_PRIVATE_KEY` (test wallet only; never commit or paste into chat)
   - `BSC_TESTNET_USDT_ADDRESS` (optional override; defaults to the USDT token linked from the official BNB testnet faucet: `0x337610d27c682E347C9cD60BD4b3b107C9d34dDd`)
   - `BSC_TESTNET_FEE_RECIPIENT` (optional; defaults to the Skilvra treasury above)
   - The deploy script checks the token contract code, reported symbol, and supported decimals before deployment.
4. Run `npm run bsc:compile` then `npm run bsc:deploy:testnet`.
5. Verify the deployed source and constructor arguments on BscScan Testnet.
6. Add the contract address and token address to the app's public network configuration only after the deployment has been independently verified.

## Contract calls

- Seller plan fee: owner calls `setSellerFeeBps(sellerWallet, 800|200|0)`.
- Buyer approves USDT allowance for the contract.
- Buyer calls `payAfterApproval(workId, sellerWallet, grossAmount)` only after the seller has marked delivery and the buyer has explicitly approved the work.
- The `workId` is one-time-use, preventing duplicate payment for the same work item.

## Integration still required before launch

This contract is only the on-chain payment primitive. The application must still add seller wallet verification, request/offer acceptance and delivery state transitions, server-side Firebase authorization, verified transaction receipt/event reconciliation, and clear buyer confirmation screens. Do not enable live payments until these are implemented, tested, and independently reviewed.

A connected wallet checkout does not mean Skilvra collects KYC information, but exchanges and third-party wallet providers may impose their own checks. Blockchain transactions are public and traceable.

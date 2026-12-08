# Escrow test plan

The escrow contract is intentionally deployed only to Base Sepolia during this phase.

Before any mainnet deployment, automated tests must cover:
- only the buyer can release or refund;
- only the seller can accept and mark delivery;
- no release before delivery;
- no refund after seller acceptance;
- only buyer/seller can dispute;
- only the configured arbiter can resolve a dispute;
- fee calculation and partial dispute splits;
- duplicate booking IDs and zero-value deposits;
- failed ERC-20 transfers and reentrancy attempts;
- exact USDC 6-decimal accounting.

A successful Solidity compilation is not a security audit. Do not use real funds until independent review, ownership confirmation, compliance review, and a separate mainnet release process are complete.

import hre from "hardhat";

const { ethers, network } = hre;
const MAINNET_CHAIN_ID = 56;
const REQUIRED_CONFIRMATION = "DEPLOY_SKILVRA_BSC_MAINNET_PAYMENTS";
const USDT = "0x55d398326f99059fF775485246999027B3197955";
const TREASURY = "0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58";

async function main() {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (network.name !== "bscMainnet" || chainId !== MAINNET_CHAIN_ID) {
    throw new Error("Deployment blocked: only BNB Smart Chain mainnet (chain ID 56) is permitted.");
  }
  if (process.env.BSC_MAINNET_DEPLOY_CONFIRMATION !== REQUIRED_CONFIRMATION) {
    throw new Error("Deployment blocked. Set BSC_MAINNET_DEPLOY_CONFIRMATION to the exact confirmation string only after independent review and explicit owner approval.");
  }
  if (!process.env.DEPLOYER_PRIVATE_KEY?.trim()) {
    throw new Error("DEPLOYER_PRIVATE_KEY is required in a secure local environment. Never commit or paste it into chat.");
  }
  const code = await ethers.provider.getCode(USDT);
  if (code === "0x") throw new Error("Pinned USDT contract has no code on the selected network.");
  const token = new ethers.Contract(USDT, [
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)"
  ], ethers.provider);
  const [symbol, decimals] = await Promise.all([token.symbol(), token.decimals()]);
  if (String(symbol).toUpperCase() !== "USDT" || Number(decimals) !== 18) {
    throw new Error("Pinned token did not return the expected USDT symbol and 18 decimals.");
  }
  const [deployer] = await ethers.getSigners();
  const factory = await ethers.getContractFactory("SkilvraBep20PaymentsMainnet");
  const payments = await factory.deploy();
  await payments.waitForDeployment();
  const contract = await payments.getAddress();
  console.log(JSON.stringify({
    network: "BNB Smart Chain Mainnet",
    chainId: MAINNET_CHAIN_ID,
    token: USDT,
    tokenSymbol: symbol,
    tokenDecimals: Number(decimals),
    contract,
    feeRecipient: TREASURY,
    owner: deployer.address,
    deploymentTx: payments.deploymentTransaction()?.hash,
    livePaymentsEnabled: false,
    warning: "Do not enable checkout until the contract is independently audited and the app's payment intent and receipt-verification routes are deployed."
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

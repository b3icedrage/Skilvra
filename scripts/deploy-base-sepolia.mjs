import hre from "hardhat";

const { ethers, network } = hre;
const BASE_SEPOLIA_CHAIN_ID = 84532;
const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

async function main() {
  if (network.name !== "baseSepolia" || Number((await ethers.provider.getNetwork()).chainId) !== BASE_SEPOLIA_CHAIN_ID) {
    throw new Error("Deployment blocked: only Base Sepolia (84532) is permitted.");
  }

  const arbiter = process.env.ESCROW_ARBITER_ADDRESS;
  const feeRecipient = process.env.ESCROW_FEE_RECIPIENT;
  const feeBps = Number(process.env.ESCROW_FEE_BPS ?? "200");

  if (!arbiter || !ethers.isAddress(arbiter)) throw new Error("Set ESCROW_ARBITER_ADDRESS to a verified test wallet.");
  if (!feeRecipient || !ethers.isAddress(feeRecipient)) throw new Error("Set ESCROW_FEE_RECIPIENT to a verified test wallet.");
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 1000) throw new Error("ESCROW_FEE_BPS must be between 0 and 1000.");

  const factory = await ethers.getContractFactory("OryvekaUsdcEscrow");
  const escrow = await factory.deploy(BASE_SEPOLIA_USDC, arbiter, feeRecipient, feeBps);
  await escrow.waitForDeployment();

  console.log(JSON.stringify({
    network: "Base Sepolia",
    chainId: BASE_SEPOLIA_CHAIN_ID,
    usdc: BASE_SEPOLIA_USDC,
    escrow: await escrow.getAddress(),
    arbiter,
    feeRecipient,
    feeBps,
    liveDepositsEnabled: false,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

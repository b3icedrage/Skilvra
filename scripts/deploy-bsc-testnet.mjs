import hre from "hardhat";

const { ethers, network } = hre;
const BSC_TESTNET_CHAIN_ID = 97;
const DEFAULT_FEE_RECIPIENT = "0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58";

async function main() {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (network.name !== "bscTestnet" || chainId !== BSC_TESTNET_CHAIN_ID) {
    throw new Error("Deployment blocked: only BNB Smart Chain testnet (chain ID 97) is permitted.");
  }

  const tokenAddress = process.env.BSC_TESTNET_USDT_ADDRESS?.trim();
  const feeRecipient = process.env.ESCROW_FEE_RECIPIENT?.trim() || DEFAULT_FEE_RECIPIENT;
  if (!tokenAddress || !ethers.isAddress(tokenAddress)) {
    throw new Error("Set BSC_TESTNET_USDT_ADDRESS to the verified BNB Chain testnet USDT token contract.");
  }
  if (!ethers.isAddress(feeRecipient) || feeRecipient === ethers.ZeroAddress) {
    throw new Error("ESCROW_FEE_RECIPIENT must be a valid public wallet address.");
  }
  const tokenCode = await ethers.provider.getCode(tokenAddress);
  if (tokenCode === "0x") throw new Error("No token contract code found at BSC_TESTNET_USDT_ADDRESS.");

  const token = new ethers.Contract(tokenAddress, [
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)"
  ], ethers.provider);
  const [decimals, symbol] = await Promise.all([token.decimals(), token.symbol()]);
  if (symbol.toUpperCase() !== "USDT" || ![6n, 18n].includes(BigInt(decimals))) {
    throw new Error("Token must report symbol USDT and use 6 or 18 decimals. Verify its official testnet address.");
  }

  const factory = await ethers.getContractFactory("SkilvraBep20Payments");
  const payments = await factory.deploy(tokenAddress, feeRecipient);
  await payments.waitForDeployment();

  console.log(JSON.stringify({
    network: "BNB Smart Chain Testnet",
    chainId: BSC_TESTNET_CHAIN_ID,
    token: tokenAddress,
    tokenSymbol: symbol,
    tokenDecimals: Number(decimals),
    contract: await payments.getAddress(),
    feeRecipient,
    owner: (await ethers.getSigners())[0].address,
    defaultSellerFeeBps: 800,
    livePaymentsEnabled: false
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

import { SplitsClient } from '@0xsplits/splits-sdk';
import { createPublicClient, createWalletClient, custom, http, parseAbi, type Address } from 'viem';
import { base } from 'viem/chains';
import { connectWalletConnectWallet } from './evm-wallet';

const BASE_CHAIN_ID = 8453;
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address;
const USDC_ABI = parseAbi(['function transfer(address to, uint256 value) returns (bool)']);

export async function payBookingWithBaseUsdc(args: {
  bookingId: string;
  idToken: string;
  intent: {
    sellerAddress: string;
    platformAddress: string;
    amountUsdc: string;
    sellerPercent: number;
    platformPercent: number;
    buyerAddress?: string;
    splitAddress?: string;
    createTxHash?: string;
    transferTxHash?: string;
    distributeTxHash?: string;
  };
}): Promise<void> {
  const projectId = (import.meta as any).env?.VITE_WALLETCONNECT_PROJECT_ID as string | undefined;
  if (!projectId) throw new Error('External wallet connection is not configured.');
  const storageKey = 'skilvra:base-usdc:' + args.bookingId;
  let localProgress: Record<string, string> = {};
  try { localProgress = JSON.parse(localStorage.getItem(storageKey) || '{}') as Record<string, string>; } catch { localProgress = {}; }
  const { provider, address, chainId } = await connectWalletConnectWallet(projectId);
  if (Number(BigInt(chainId)) !== BASE_CHAIN_ID) throw new Error('Connect your wallet to Base before continuing.');

  const account = address as Address;
  const savedBuyer = String((args.intent as any).buyerAddress || localProgress.buyerAddress || '');
  if (savedBuyer && savedBuyer.toLowerCase() !== account.toLowerCase()) throw new Error('Reconnect the same wallet that started this Base USDC payment.');
  const persistLocal = (patch: Record<string, string>) => {
    localProgress = { ...localProgress, buyerAddress: account, ...patch };
    localStorage.setItem(storageKey, JSON.stringify(localProgress));
  };
  const publicClient = createPublicClient({ chain: base, transport: http('https://mainnet.base.org') });
  const walletClient = createWalletClient({ account, chain: base, transport: custom(provider as any) });
  const splits = new SplitsClient({ chainId: BASE_CHAIN_ID, publicClient, walletClient } as any);

  const saveProgress = async (stage: string, splitAddress: Address, txHash: string) => {
    const response = await fetch('/api/base-splits/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + args.idToken },
      body: JSON.stringify({ bookingId: args.bookingId, stage, buyerAddress: account, splitAddress, txHash }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.saved !== true) throw new Error(result.error || 'Could not save payment progress. Do not pay again; retry from the same booking.');
  };

  let splitAddress = ((args.intent as any).splitAddress || localProgress.splitAddress) as Address | undefined;
  let createTxHash = ((args.intent as any).createTxHash || localProgress.createTxHash) as string | undefined;
  if (!splitAddress || !createTxHash) {
    const created = await splits.splitV2.createSplit({
      recipients: [
        { address: args.intent.sellerAddress as Address, percentAllocation: args.intent.sellerPercent },
        ...(args.intent.platformPercent > 0 ? [{ address: args.intent.platformAddress as Address, percentAllocation: args.intent.platformPercent }] : []),
      ],
      distributorFeePercent: 0,
      totalAllocationPercent: 100,
      splitType: 'push' as any,
      ownerAddress: account,
      creatorAddress: account,
      chainId: BASE_CHAIN_ID,
    });
    splitAddress = created.splitAddress;
    createTxHash = created.event.transactionHash;
    if (!splitAddress || !createTxHash) throw new Error('0xSplits did not confirm the new payment split.');
    persistLocal({ splitAddress, createTxHash });
  }
  persistLocal({ splitAddress: String(splitAddress), createTxHash: String(createTxHash) });
  await saveProgress('split_created', splitAddress!, createTxHash!);

  let transferTxHash = ((args.intent as any).transferTxHash || localProgress.transferTxHash) as string | undefined;
  if (!transferTxHash) {
    transferTxHash = await walletClient.writeContract({
      address: BASE_USDC, abi: USDC_ABI, functionName: 'transfer',
      args: [splitAddress, BigInt(args.intent.amountUsdc)], account, chain: base,
    });
    const transferReceipt = await publicClient.waitForTransactionReceipt({ hash: transferTxHash as any });
    if (transferReceipt.status !== 'success') throw new Error('The USDC transfer did not confirm.');
    persistLocal({ splitAddress: String(splitAddress), createTxHash: String(createTxHash), transferTxHash });
  }
  persistLocal({ splitAddress: String(splitAddress), createTxHash: String(createTxHash), transferTxHash: String(transferTxHash) });
  await saveProgress('usdc_transferred', splitAddress!, transferTxHash!);

  let distributeTxHash = ((args.intent as any).distributeTxHash || localProgress.distributeTxHash) as string | undefined;
  if (!distributeTxHash) {
    const distribution = await splits.splitV2.distribute({
      splitAddress, tokenAddress: BASE_USDC, distributorAddress: account, chainId: BASE_CHAIN_ID,
    });
    distributeTxHash = distribution.event.transactionHash;
    if (!distributeTxHash) throw new Error('0xSplits did not confirm the distribution transaction.');
    const distributionReceipt = await publicClient.waitForTransactionReceipt({ hash: distributeTxHash as any });
    if (distributionReceipt.status !== 'success') throw new Error('USDC reached the split, but distribution did not confirm. Do not pay again; retry from the same booking.');
    persistLocal({ splitAddress: String(splitAddress), createTxHash: String(createTxHash), transferTxHash: String(transferTxHash), distributeTxHash });
  }
  persistLocal({ splitAddress: String(splitAddress), createTxHash: String(createTxHash), transferTxHash: String(transferTxHash), distributeTxHash: String(distributeTxHash) });
  await saveProgress('distributed', splitAddress!, distributeTxHash!);
  const response = await fetch('/api/base-splits/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + args.idToken },
    body: JSON.stringify({
      bookingId: args.bookingId,
      buyerAddress: account,
      splitAddress,
      createTxHash,
      transferTxHash,
      distributeTxHash,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.verified !== true) {
    throw new Error(result.error || 'Transactions were submitted, but Skilvra has not verified them yet. Do not pay again; retry from the same booking or contact support with split address ' + splitAddress);
  }
  localStorage.removeItem(storageKey);
}

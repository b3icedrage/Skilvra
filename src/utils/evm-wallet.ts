/**
 * Wallet-agnostic EVM connection helper for Skilvra.
 * Supports injected EIP-1193 wallets and EIP-6963 discovery
 * (MetaMask, Binance Web3 Wallet, Trust Wallet and compatible providers).
 * WalletConnect external-app sessions are initiated by the checkout component.
 */

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  providers?: Eip1193Provider[];
  isMetaMask?: boolean;
  isTrust?: boolean;
  isBinance?: boolean;
  [key: string]: unknown;
}

export interface WalletInfo {
  uuid: string;
  name: string;
  rdns: string;
  icon?: string;
  provider: Eip1193Provider;
}

const BSC_CHAIN_ID = '0x38';
const BSC_CHAIN = {
  chainId: BSC_CHAIN_ID,
  chainName: 'BNB Smart Chain',
  nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
  rpcUrls: ['https://bsc-dataseed.bnbchain.org'],
  blockExplorerUrls: ['https://bscscan.com'],
};

export async function discoverEvmWallets(timeoutMs = 350): Promise<WalletInfo[]> {
  if (typeof window === 'undefined') return [];
  const found = new Map<string, WalletInfo>();
  const onAnnounce = (event: Event) => {
    const detail = (event as CustomEvent).detail as {
      info?: { uuid?: string; name?: string; rdns?: string; icon?: string };
      provider?: Eip1193Provider;
    } | undefined;
    if (!detail?.provider || !detail.info?.uuid) return;
    found.set(detail.info.uuid, {
      uuid: detail.info.uuid,
      name: detail.info.name || 'EVM Wallet',
      rdns: detail.info.rdns || '',
      icon: detail.info.icon,
      provider: detail.provider,
    });
  };

  window.addEventListener('eip6963:announceProvider', onAnnounce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  await new Promise((resolve) => window.setTimeout(resolve, timeoutMs));
  window.removeEventListener('eip6963:announceProvider', onAnnounce);

  const injected = (window as Window & { ethereum?: Eip1193Provider }).ethereum;
  const providers = injected?.providers?.length ? injected.providers : injected ? [injected] : [];
  providers.forEach((provider, index) => {
    const name = provider.isBinance ? 'Binance Web3 Wallet'
      : provider.isTrust ? 'Trust Wallet'
      : provider.isMetaMask ? 'MetaMask'
      : 'Browser Wallet';
    const key = `injected-${index}-${name}`;
    if (![...found.values()].some((wallet) => wallet.provider === provider)) {
      found.set(key, { uuid: key, name, rdns: '', provider });
    }
  });
  return [...found.values()];
}

function normalizeChainId(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'bigint') {
    try { return `0x${BigInt(value).toString(16)}`; } catch { return ''; }
  }
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const parsed = trimmed.startsWith('0x') ? BigInt(trimmed) : BigInt(trimmed);
    return `0x${parsed.toString(16)}`;
  } catch {
    return '';
  }
}

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function readChainId(provider: Eip1193Provider): Promise<string> {
  return normalizeChainId(await provider.request({ method: 'eth_chainId' }));
}

export async function connectEvmWallet(provider: Eip1193Provider): Promise<{ address: string; chainId: string }> {
  const accounts = await provider.request({ method: 'eth_requestAccounts' }) as string[];
  const address = accounts?.[0];
  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error('The wallet did not return a valid account address.');
  }

  let chainId = await readChainId(provider);
  if (chainId !== BSC_CHAIN_ID) {
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: BSC_CHAIN_ID }] });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 4902) {
        try {
          await provider.request({ method: 'wallet_addEthereumChain', params: [BSC_CHAIN] });
        } catch (addError) {
          const addCode = (addError as { code?: number })?.code;
          if (addCode === 4001) throw new Error('Please approve adding BNB Smart Chain in your wallet to continue.');
          throw new Error('Your wallet could not add BNB Smart Chain automatically. Please select BNB Smart Chain in the wallet and reconnect.');
        }
      } else if (code === 4001) {
        throw new Error('Please approve the BNB Smart Chain network switch in your wallet to continue.');
      } else {
        throw new Error('Your wallet does not support automatic network switching. Select BNB Smart Chain in the wallet, then reconnect.');
      }
    }

    // Some mobile wallets resolve the switch request before their active chain
    // has propagated to the WalletConnect provider. Briefly wait for it.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      chainId = await readChainId(provider);
      if (chainId === BSC_CHAIN_ID) break;
      await delay(250);
    }
  }

  if (chainId !== BSC_CHAIN_ID) {
    throw new Error('BNB Smart Chain switch was requested, but the wallet has not confirmed it yet. Approve the network change in your wallet and tap Connect again.');
  }
  return { address, chainId: BSC_CHAIN_ID };
}

export function shortenWalletAddress(address: string): string {
  return /^0x[a-fA-F0-9]{40}$/.test(address)
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : '';
}


/** Open Reown AppKit's mobile-first wallet chooser for external wallets. */
let reownAppKitInstance: any = null;
let reownAppKitPromise: Promise<any> | null = null;

/** Warm AppKit before the user taps so the mobile wallet handoff keeps user activation. */
export function prepareWalletConnectWallet(projectId: string): Promise<void> {
  if (!projectId || reownAppKitInstance) return Promise.resolve();
  if (!reownAppKitPromise) {
    reownAppKitPromise = (async () => {
      const [{ createAppKit }, { EthersAdapter }, { BitcoinAdapter }, { base, bsc, bitcoin }] = await Promise.all([
        import('@reown/appkit'),
        import('@reown/appkit-adapter-ethers'),
        import('@reown/appkit-adapter-bitcoin'),
        import('@reown/appkit/networks'),
      ]);
      reownAppKitInstance = createAppKit({
        adapters: [new EthersAdapter(), new BitcoinAdapter({ projectId })],
        networks: [base, bsc, bitcoin] as any,
        defaultNetwork: base as any,
        projectId,
        metadata: {
          name: 'Skilvra',
          description: 'Skilvra marketplace',
          url: window.location.origin,
          icons: [],
        },
        themeMode: 'dark',
        features: { analytics: false, email: false, socials: false, swaps: false },
      });
    })().catch((error) => {
      reownAppKitPromise = null;
      throw error;
    });
  }
  return reownAppKitPromise.then(() => undefined);
}

export function openWalletConnectModal(): void {
  if (!reownAppKitInstance) throw new Error('Wallet connector is still initializing. Please try again.');
  reownAppKitInstance.open({ view: 'Connect' });
}

export async function connectWalletConnectWallet(projectId: string): Promise<{
  provider: Eip1193Provider;
  address: string;
  chainId: string;
}> {
  if (!projectId) throw new Error('Wallet connections are not configured yet. Please try again later.');

  // Components prewarm AppKit on mount. When ready, open() runs synchronously
  // in the tap handler, allowing Android to launch the selected wallet app.
  const appKit = reownAppKitInstance ?? await prepareWalletConnectWallet(projectId).then(() => reownAppKitInstance);
  if (!appKit) throw new Error('Wallet chooser could not be initialized. Please try again.');

  appKit.open({ view: 'Connect', namespace: 'eip155' });

  for (let attempt = 0; attempt < 240; attempt += 1) {
    const walletProvider = appKit.getWalletProvider?.();
    if (walletProvider && typeof walletProvider.request === 'function') {
      const provider = walletProvider as Eip1193Provider;
      try {
        const accounts = await provider.request({ method: 'eth_accounts' }) as string[];
        if (accounts?.[0]) {
          const connected = await connectEvmWallet(provider);
          return { provider, address: connected.address, chainId: connected.chainId };
        }
      } catch {
        // The relay/provider can appear a moment before the approved session is ready.
      }
    }
    await delay(500);
  }

  try { appKit.close?.(); } catch { /* no-op */ }
  throw new Error('Wallet connection timed out. Keep Bitcoin.com Wallet open, approve the Skilvra connection, then try again.');
}

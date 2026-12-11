/**
 * Privy multi-network treasury configuration.
 *
 * This module describes configured treasury resources only. It never signs,
 * broadcasts, or submits transactions. Transfer execution stays disabled
 * until chain-specific adapters and end-to-end tests are implemented.
 */
export type PrivyNetworkFamily = 'evm' | 'solana' | 'bitcoin';
export type PrivyNetwork = {
  id: string;
  label: string;
  family: PrivyNetworkFamily;
  chainType: 'ethereum' | 'solana' | 'bitcoin-segwit';
  caip2: string;
  nativeAsset: string;
  automaticTokenTransfers: boolean;
};

export type PrivyTreasuryAsset = {
  symbol: string;
  address: string;
  decimals: number;
};

type NetworkTreasuryConfig = {
  walletId?: string;
  policyId?: string;
  assets?: PrivyTreasuryAsset[];
};

const NETWORKS: PrivyNetwork[] = [
  { id: 'ethereum', label: 'Ethereum', family: 'evm', chainType: 'ethereum', caip2: 'eip155:1', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'base', label: 'Base', family: 'evm', chainType: 'ethereum', caip2: 'eip155:8453', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'polygon', label: 'Polygon', family: 'evm', chainType: 'ethereum', caip2: 'eip155:137', nativeAsset: 'POL', automaticTokenTransfers: false },
  { id: 'arbitrum', label: 'Arbitrum One', family: 'evm', chainType: 'ethereum', caip2: 'eip155:42161', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'optimism', label: 'Optimism', family: 'evm', chainType: 'ethereum', caip2: 'eip155:10', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'solana', label: 'Solana', family: 'solana', chainType: 'solana', caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', nativeAsset: 'SOL', automaticTokenTransfers: false },
  { id: 'bitcoin', label: 'Bitcoin', family: 'bitcoin', chainType: 'bitcoin-segwit', caip2: 'bip122:000000000019d6689c085ae165831e93', nativeAsset: 'BTC', automaticTokenTransfers: false },
];

export const PRIVY_NETWORKS = NETWORKS;

function readNetworkConfig(): Record<string, NetworkTreasuryConfig> {
  const raw = process.env.PRIVY_NETWORK_CONFIG_JSON?.trim();
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, NetworkTreasuryConfig>;
  } catch {
    return {};
  }
}

function validAsset(asset: PrivyTreasuryAsset, family: PrivyNetworkFamily): boolean {
  if (!asset || typeof asset.symbol !== 'string' || !asset.symbol.trim()) return false;
  if (typeof asset.address !== 'string' || !asset.address.trim()) return false;
  if (!Number.isInteger(asset.decimals) || asset.decimals < 0 || asset.decimals > 18) return false;
  if (family === 'evm') return /^0x[a-fA-F0-9]{40}$/.test(asset.address);
  if (family === 'solana') return asset.address.length >= 32 && asset.address.length <= 44;
  return asset.address.toLowerCase() === 'btc';
}

export function getPrivyNetworkReadiness() {
  const configs = readNetworkConfig();
  return NETWORKS.map((network) => {
    const config = configs[network.id] || {};
    const assets = Array.isArray(config.assets)
      ? config.assets.filter((asset) => validAsset(asset, network.family))
      : [];
    const walletConfigured = typeof config.walletId === 'string' && config.walletId.trim().length > 0;
    const policyConfigured = typeof config.policyId === 'string' && config.policyId.trim().length > 0;
    return {
      ...network,
      walletConfigured,
      policyConfigured,
      supportedAssets: assets,
      status: walletConfigured && policyConfigured && assets.length > 0 ? 'configured_pending_tests' : 'setup_required',
    };
  });
}

export function getPrivyConfigurationStatus() {
  const appId = Boolean(process.env.PRIVY_APP_ID?.trim());
  const appSecret = Boolean(process.env.PRIVY_APP_SECRET?.trim());
  const authorizationKey = Boolean(process.env.PRIVY_AUTHORIZATION_PRIVATE_KEY?.trim());
  const treasuryEnabled = process.env.PRIVY_TREASURY_ENABLED === 'true';
  const networkReadiness = getPrivyNetworkReadiness();
  const configuredNetworks = networkReadiness.filter((network) => network.status === 'configured_pending_tests').length;
  return {
    configured: appId && appSecret && authorizationKey && configuredNetworks === NETWORKS.length,
    appIdConfigured: appId,
    appSecretConfigured: appSecret,
    authorizationKeyConfigured: authorizationKey,
    configuredNetworks,
    totalNetworks: NETWORKS.length,
    liveEnabled: treasuryEnabled,
    transfersEnabled: false,
    note: 'Configuration is not transfer readiness. All networks remain disabled until chain adapters, policy enforcement, idempotency, confirmation handling and low-value end-to-end tests are complete.',
  };
}

export function getPrivyNetwork(networkId: string) {
  return NETWORKS.find((network) => network.id === networkId);
}

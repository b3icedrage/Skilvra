/**
 * Privy treasury foundation.
 *
 * This module deliberately does not send funds. Real transfers remain disabled
 * until a Privy app, service authorization, per-chain policies, wallet IDs,
 * and token contracts/programs have been configured and tested.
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

export const PRIVY_NETWORKS: PrivyNetwork[] = [
  { id: 'ethereum', label: 'Ethereum', family: 'evm', chainType: 'ethereum', caip2: 'eip155:1', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'base', label: 'Base', family: 'evm', chainType: 'ethereum', caip2: 'eip155:8453', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'polygon', label: 'Polygon', family: 'evm', chainType: 'ethereum', caip2: 'eip155:137', nativeAsset: 'POL', automaticTokenTransfers: false },
  { id: 'arbitrum', label: 'Arbitrum One', family: 'evm', chainType: 'ethereum', caip2: 'eip155:42161', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'optimism', label: 'Optimism', family: 'evm', chainType: 'ethereum', caip2: 'eip155:10', nativeAsset: 'ETH', automaticTokenTransfers: false },
  { id: 'solana', label: 'Solana', family: 'solana', chainType: 'solana', caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', nativeAsset: 'SOL', automaticTokenTransfers: false },
  { id: 'bitcoin', label: 'Bitcoin', family: 'bitcoin', chainType: 'bitcoin-segwit', caip2: 'bip122:000000000019d6689c085ae165831e93', nativeAsset: 'BTC', automaticTokenTransfers: false },
];

export function getPrivyConfigurationStatus() {
  const appId = Boolean(process.env.PRIVY_APP_ID?.trim());
  const appSecret = Boolean(process.env.PRIVY_APP_SECRET?.trim());
  const authorizationKey = Boolean(process.env.PRIVY_AUTHORIZATION_PRIVATE_KEY?.trim());
  const policyIds = Boolean(process.env.PRIVY_POLICY_IDS?.trim());
  const liveEnabled = process.env.PRIVY_TREASURY_ENABLED === 'true';
  return {
    configured: appId && appSecret && authorizationKey && policyIds,
    appIdConfigured: appId,
    appSecretConfigured: appSecret,
    authorizationKeyConfigured: authorizationKey,
    policiesConfigured: policyIds,
    liveEnabled,
    transfersEnabled: false,
    supportedNetworkCount: PRIVY_NETWORKS.length,
    note: 'Privy transfer execution is intentionally disabled until chain-specific policies, treasury wallets, token contracts and test transactions are verified.',
  };
}

export function getPrivyNetwork(networkId: string) {
  return PRIVY_NETWORKS.find((network) => network.id === networkId);
}

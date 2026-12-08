import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, Wallet } from 'lucide-react';
import {
  connectEvmWallet,
  discoverEvmWallets,
  shortenWalletAddress,
  type Eip1193Provider,
  type WalletInfo,
} from '../utils/evm-wallet';

export function WalletConnect() {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [selected, setSelected] = useState('');
  const [account, setAccount] = useState('');
  const [provider, setProvider] = useState<Eip1193Provider | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    discoverEvmWallets().then((items) => {
      if (!active) return;
      setWallets(items);
      if (items[0]) setSelected(items[0].uuid);
    }).catch(() => {
      if (active) setError('Could not detect a browser wallet.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!provider) return;
    const onAccountsChanged = (accounts: unknown) => {
      const next = Array.isArray(accounts) ? String(accounts[0] ?? '') : '';
      setAccount(next);
    };
    const onChainChanged = () => {
      setError('Wallet network changed. Reconnect to continue on BNB Smart Chain.');
      setAccount('');
    };
    provider.on?.('accountsChanged', onAccountsChanged);
    provider.on?.('chainChanged', onChainChanged);
    return () => {
      provider.removeListener?.('accountsChanged', onAccountsChanged);
      provider.removeListener?.('chainChanged', onChainChanged);
    };
  }, [provider]);

  const connect = async () => {
    const wallet = wallets.find((item) => item.uuid === selected) ?? wallets[0];
    if (!wallet) {
      setError('No compatible wallet detected. Open Skilvra inside MetaMask, Binance Web3 Wallet, Trust Wallet, or another EVM wallet browser.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await connectEvmWallet(wallet.provider);
      setProvider(wallet.provider);
      setAccount(result.address);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Wallet connection failed.');
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    return <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-200" aria-live="polite">
      <CheckCircle2 className="h-4 w-4" /> BNB Smart Chain · {shortenWalletAddress(account)}
      <button type="button" onClick={() => { setAccount(''); setProvider(null); }} className="ml-1 text-emerald-100 underline">Disconnect</button>
    </div>;
  }

  return <div className="flex flex-wrap items-center gap-2">
    {wallets.length > 1 && <label className="relative">
      <span className="sr-only">Choose wallet</span>
      <select value={selected} onChange={(event) => setSelected(event.target.value)} className="max-w-40 appearance-none rounded-xl border border-white/10 bg-[#151C2C] py-3 pl-3 pr-8 text-xs text-white">
        {wallets.map((wallet) => <option key={wallet.uuid} value={wallet.uuid}>{wallet.name}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
    </label>}
    <button type="button" onClick={connect} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-3 py-3 text-xs font-bold text-indigo-100 disabled:opacity-50">
      <Wallet className="h-4 w-4" /> {busy ? 'Connecting…' : 'Connect wallet'}
    </button>
    {error && <p role="alert" className="w-full text-xs text-rose-300">{error}</p>}
  </div>;
}

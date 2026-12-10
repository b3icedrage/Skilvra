import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useAppKitAccount } from '@reown/appkit/react';
import { openWalletConnectModal, prepareWalletConnectWallet } from '../utils/evm-wallet';

type Props = { user: User; onConnected?: (address: string, namespace: 'eip155' | 'bip122') => void };

export function WalletConnectButton(props: Props) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const projectId = (import.meta as any).env?.VITE_WALLETCONNECT_PROJECT_ID as string | undefined;

  useEffect(() => {
    let active = true;
    if (!projectId) { setError('Wallet connection is not configured.'); return; }
    prepareWalletConnectWallet(projectId)
      .then(() => { if (active) setReady(true); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Wallet connector unavailable.'); });
    return () => { active = false; };
  }, [projectId]);

  if (!ready) {
    return <div className="space-y-2">
      <button type="button" disabled className="flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white opacity-50">
        Preparing wallet options…
      </button>
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
    </div>;
  }

  return <ConnectedWalletButton {...props} onError={setError} error={error} />;
}

function ConnectedWalletButton({ user, onConnected, onError, error }: Props & { onError: (value: string) => void; error: string }) {
  const evm = useAppKitAccount({ namespace: 'eip155' });
  const bitcoin = useAppKitAccount({ namespace: 'bip122' });
  const [busy, setBusy] = useState(false);
  const connected = bitcoin.isConnected && bitcoin.address
    ? { address: bitcoin.address, namespace: 'bip122' as const, caipAddress: bitcoin.caipAddress || '' }
    : evm.isConnected && evm.address
      ? { address: evm.address, namespace: 'eip155' as const, caipAddress: evm.caipAddress || '' }
      : null;

  useEffect(() => {
    if (!connected?.address || !user?.uid) return;
    let active = true;
    setBusy(true);
    void (async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/crypto/wallet-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ namespace: connected.namespace, address: connected.address, caipAddress: connected.caipAddress }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not save the connected wallet to your account.');
        if (active) {
          onError('');
          onConnected?.(connected.address, connected.namespace);
        }
      } catch (cause) {
        if (active) onError(cause instanceof Error ? cause.message : 'Could not save the connected wallet to your account.');
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, [connected?.address, connected?.caipAddress, connected?.namespace, user?.uid]);

  const connect = () => {
    onError('');
    try { openWalletConnectModal(); }
    catch (cause) { onError(cause instanceof Error ? cause.message : 'Wallet chooser is not ready yet.'); }
  };
  const short = connected?.address ? connected.address.length > 18
    ? connected.address.slice(0, 8) + '…' + connected.address.slice(-6)
    : connected.address : '';

  return <div className="space-y-2">
    <button type="button" disabled={busy} onClick={connect}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">
      {busy ? 'Saving wallet…' : connected ? 'Wallet connected · Change wallet' : 'Connect wallet'}
    </button>
    {connected && <p className="break-all text-xs text-emerald-700">Linked {connected.namespace === 'bip122' ? 'Bitcoin' : 'EVM'} wallet: {short}</p>}
    {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
    <p className="text-[11px] leading-4 text-slate-500">Connect with a supported wallet app. Skilvra stores only your public address and network. Never share your recovery phrase or private key.</p>
  </div>;
}

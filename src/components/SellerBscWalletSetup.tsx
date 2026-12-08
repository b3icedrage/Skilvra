import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Wallet } from 'lucide-react';
import { BrowserProvider } from 'ethers';
import { connectEvmWallet, discoverEvmWallets, shortenWalletAddress, type Eip1193Provider, type WalletInfo } from '../utils/evm-wallet';

export function SellerBscWalletSetup({ getAuthToken }: { getAuthToken: () => Promise<string> }) {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [selected, setSelected] = useState('');
  const [provider, setProvider] = useState<Eip1193Provider | null>(null);
  const [address, setAddress] = useState('');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    discoverEvmWallets().then((items) => {
      if (!active) return;
      setWallets(items);
      if (items[0]) setSelected(items[0].uuid);
    });
    return () => { active = false; };
  }, []);

  const register = async () => {
    setBusy(true); setError('');
    try {
      const wallet = wallets.find((item) => item.uuid === selected) ?? wallets[0];
      if (!wallet) throw new Error('Open Skilvra inside MetaMask, Binance Web3 Wallet, Trust Wallet, or another compatible wallet browser.');
      const connected = await connectEvmWallet(wallet.provider);
      setProvider(wallet.provider); setAddress(connected.address);
      const token = await getAuthToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const challengeResponse = await fetch('/api/crypto/seller-wallet', {
        method: 'POST', headers, body: JSON.stringify({ action: 'challenge', address: connected.address }),
      });
      const challenge = await challengeResponse.json();
      if (!challengeResponse.ok || !challenge.message) throw new Error(challenge.error || 'Could not create wallet verification message.');
      const signer = await new BrowserProvider(wallet.provider as any).getSigner();
      const signature = await signer.signMessage(challenge.message);
      const verifyResponse = await fetch('/api/crypto/seller-wallet', {
        method: 'POST', headers, body: JSON.stringify({ action: 'verify', signature }),
      });
      const result = await verifyResponse.json();
      if (!verifyResponse.ok || !result.verified) throw new Error(result.error || 'Wallet ownership verification failed.');
      setVerified(true); setAddress(result.address);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify seller wallet.');
    } finally { setBusy(false); }
  };

  return <section className="mb-5 rounded-xl border border-emerald-400/20 bg-[#151C2C] p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-sm font-bold text-white">Crypto seller wallet</h2><p className="mt-1 text-xs text-slate-400">Verify the BNB Smart Chain wallet that receives your booking earnings.</p></div>
      <button type="button" disabled={busy || verified} onClick={() => void register()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin"/> : verified ? <CheckCircle2 className="h-4 w-4"/> : <Wallet className="h-4 w-4"/>}
        {busy ? 'Verifying…' : verified ? 'Wallet verified' : 'Connect & verify wallet'}
      </button>
    </div>
    {address && <p className="mt-3 text-xs text-emerald-200">{verified ? 'Verified wallet: ' : 'Connected wallet: '}{shortenWalletAddress(address)}</p>}
    {wallets.length > 1 && !verified && <select value={selected} onChange={(e) => setSelected(e.target.value)} className="mt-3 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white">{wallets.map((wallet) => <option key={wallet.uuid} value={wallet.uuid}>{wallet.name}</option>)}</select>}
    {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
    <p className="mt-3 text-[11px] leading-4 text-slate-500">Skilvra asks you to sign a message only. It never asks for your recovery phrase or private key. Wallet changes require re-verification.</p>
  </section>;
}

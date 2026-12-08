import React, { useEffect, useState } from 'react';
import { BrowserProvider, Contract, formatUnits } from 'ethers';
import { CheckCircle2, Loader2, Wallet, X } from 'lucide-react';
import { discoverEvmWallets, connectEvmWallet, shortenWalletAddress, type Eip1193Provider, type WalletInfo } from '../utils/evm-wallet';
import type { ServiceBooking } from '../utils/marketplace';

const TOKEN_ABI = [
  'function allowance(address owner,address spender) view returns (uint256)',
  'function approve(address spender,uint256 amount) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
];
const PAYMENT_ABI = ['function payAfterApproval(bytes32 workId,address seller,uint256 grossAmount,uint256 validUntil)'];

type Intent = {
  workId: string; buyerWallet: string; sellerWallet: string; grossAmount: string;
  tokenAddress: string; contractAddress: string; chainId: number; feeBps: number;
  sellerNetAmount: string; platformFeeAmount: string; planId: string; expiresAt: string;
};

interface Props {
  booking: ServiceBooking | null;
  getAuthToken: () => Promise<string>;
  onClose: () => void;
  onPaid: (bookingId: string) => void;
}

export function BscPaymentCheckoutModal({ booking, getAuthToken, onClose, onPaid }: Props) {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [selected, setSelected] = useState('');
  const [provider, setProvider] = useState<Eip1193Provider | null>(null);
  const [address, setAddress] = useState('');
  const [intent, setIntent] = useState<Intent | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [txHash, setTxHash] = useState('');
  const [paid, setPaid] = useState(false);
  const walletConnectProjectId = (import.meta as any).env?.VITE_WALLETCONNECT_PROJECT_ID as string | undefined;

  useEffect(() => {
    let active = true;
    discoverEvmWallets().then((items) => {
      if (!active) return;
      setWallets(items);
      if (items[0]) setSelected(items[0].uuid);
    }).catch(() => { if (active) setError('Could not detect an injected wallet. Open Skilvra in your wallet app browser.'); });
    return () => { active = false; };
  }, []);

  if (!booking) return null;

  const request = async (path: string, body: Record<string, unknown>) => {
    const token = await getAuthToken();
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Crypto checkout request failed.');
    return data;
  };

  const connectWalletConnect = async () => {
    if (!walletConnectProjectId) {
      throw new Error('WalletConnect is not configured yet. Skilvra needs its Reown project ID before external wallet connections can be enabled.');
    }
    const { EthereumProvider } = await import('@walletconnect/ethereum-provider');
    const wc = await EthereumProvider.init({
      projectId: walletConnectProjectId,
      chains: [56],
      optionalChains: [56],
      showQrModal: true,
      methods: ['eth_sendTransaction', 'personal_sign', 'eth_sign', 'eth_signTypedData', 'eth_signTypedData_v4'],
      events: ['chainChanged', 'accountsChanged'],
      metadata: {
        name: 'Skilvra',
        description: 'Skilvra marketplace payments',
        url: window.location.origin,
        icons: [],
      },
    });
    await wc.connect();
    const result = await connectEvmWallet(wc as unknown as Eip1193Provider);
    setProvider(wc as unknown as Eip1193Provider);
    setAddress(result.address);
  };

  const connect = async () => {
    const wallet = wallets.find((item) => item.uuid === selected) ?? wallets[0];
    if (!wallet) throw new Error('No injected wallet found. Use MetaMask, Binance Web3 Wallet, Trust Wallet, or another compatible wallet browser.');
    const result = await connectEvmWallet(wallet.provider);
    setProvider(wallet.provider);
    setAddress(result.address);
  };

  const verify = async (hash: string) => {
    const result = await request('/api/crypto/verify-booking-payment', { bookingId: booking.id, txHash: hash });
    if (result.paid) {
      setPaid(true);
      onPaid(booking.id);
    } else if (result.pending) {
      setError(result.message || 'Transaction is awaiting confirmations. Tap Verify payment again shortly.');
    }
  };

  const pay = async () => {
    if (!consent || busy) return;
    setBusy(true); setError('');
    try {
      let activeProvider = provider;
      let activeAddress = address;
      if (!activeProvider || !activeAddress) {
        const wallet = wallets.find((item) => item.uuid === selected) ?? wallets[0];
        if (!wallet) throw new Error('No compatible wallet detected. Open this page inside your wallet app.');
        const result = await connectEvmWallet(wallet.provider);
        activeProvider = wallet.provider;
        activeAddress = result.address;
        setProvider(activeProvider); setAddress(activeAddress);
      }
      const quote = await request('/api/crypto/booking-payment-intent', { bookingId: booking.id, buyerWallet: activeAddress }) as Intent;
      if (quote.chainId !== 56 || quote.buyerWallet.toLowerCase() !== activeAddress.toLowerCase()) throw new Error('The payment quote does not match your connected BNB Smart Chain wallet.');
      if (new Date(quote.expiresAt).getTime() <= Date.now()) throw new Error('This payment quote expired. Close checkout and try again.');
      setIntent(quote);

      const browser = new BrowserProvider(activeProvider as any);
      const signer = await browser.getSigner();
      const token = new Contract(quote.tokenAddress, TOKEN_ABI, signer);
      const balance = await token.balanceOf(activeAddress) as bigint;
      if (balance < BigInt(quote.grossAmount)) throw new Error(`Insufficient BSC-USD balance. Required: ${formatUnits(quote.grossAmount, 18)} BSC-USD.`);
      const currentAllowance = await token.allowance(activeAddress, quote.contractAddress) as bigint;
      if (currentAllowance < BigInt(quote.grossAmount)) {
        const approval = await token.approve(quote.contractAddress, quote.grossAmount);
        await approval.wait();
      }
      const payment = new Contract(quote.contractAddress, PAYMENT_ABI, signer);
      const transaction = await payment.payAfterApproval(quote.workId, quote.sellerWallet, quote.grossAmount, Math.floor(new Date(quote.expiresAt).getTime() / 1000));
      setTxHash(transaction.hash);
      await transaction.wait();
      await verify(transaction.hash);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Crypto payment failed. No payment status was assumed.');
    } finally {
      setBusy(false);
    }
  };

  const retryVerify = async () => {
    if (!txHash || busy) return;
    setBusy(true); setError('');
    try { await verify(txHash); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not verify transaction yet.'); }
    finally { setBusy(false); }
  };

  return <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="bsc-checkout-title">
    <section className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-700 bg-[#111827] text-white shadow-2xl sm:rounded-2xl">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">BNB Smart Chain · BSC-USD</p><h2 id="bsc-checkout-title" className="mt-1 text-lg font-bold">Pay with your wallet</h2></div>
        <button type="button" onClick={onClose} aria-label="Close checkout" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><X className="h-5 w-5"/></button>
      </header>
      <div className="space-y-4 overflow-y-auto px-5 py-5">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-slate-400">Booking</p><p className="mt-1 text-sm font-semibold">{booking.taskSummary}</p>
          {intent ? <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-400">Total (BSC-USD)</span><strong>{formatUnits(intent.grossAmount, 18)}</strong></div>
            <div className="flex justify-between"><span className="text-slate-400">Seller receives</span><strong>{formatUnits(intent.sellerNetAmount, 18)}</strong></div>
            <div className="flex justify-between"><span className="text-slate-400">Skilvra fee ({intent.feeBps / 100}%)</span><strong>{formatUnits(intent.platformFeeAmount, 18)}</strong></div>
            <p className="pt-2 text-[11px] text-slate-400">Seller plan: {intent.planId}. Quote expires {new Date(intent.expiresAt).toLocaleTimeString()}.</p>
          </div> : <p className="mt-2 text-xs text-slate-400">The server will calculate your exact amount and fee before the wallet asks you to approve payment.</p>}
        </div>
        {!address ? <div className="flex flex-wrap gap-2">
          {wallets.length > 1 && <select value={selected} onChange={(e) => setSelected(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-3 text-sm">{wallets.map((wallet) => <option key={wallet.uuid} value={wallet.uuid}>{wallet.name}</option>)}</select>}
          <button type="button" disabled={busy || wallets.length === 0} onClick={() => void connect().catch((e) => setError(e.message))} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-bold disabled:opacity-50"><Wallet className="h-4 w-4"/>Connect wallet</button>
          <button type="button" disabled={busy || !walletConnectProjectId} title={!walletConnectProjectId ? 'WalletConnect requires VITE_WALLETCONNECT_PROJECT_ID in the deployment environment.' : 'Connect an external wallet app'} onClick={() => void connectWalletConnect().catch((e) => setError(e instanceof Error ? e.message : 'WalletConnect connection failed.'))} className="w-full rounded-lg border border-indigo-400/40 bg-indigo-500/10 px-4 py-3 text-sm font-semibold text-indigo-100 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">Connect another wallet app</button>
        </div> : <p className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-200"><CheckCircle2 className="mr-2 inline h-4 w-4"/>Connected: {shortenWalletAddress(address)} · BNB Smart Chain</p>}
        <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100">This is a direct blockchain transfer, not escrow. Once confirmed, the payment is generally irreversible. Only approve if the seller, amount, token and network are correct. Network gas fees are paid separately in BNB.</p>
        <label className="flex items-start gap-3 text-xs leading-5 text-slate-300"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4"/>I have reviewed the payment details and understand that confirmed crypto transfers are generally irreversible.</label>
        {txHash && <p className="break-all rounded-lg bg-white/5 p-3 text-xs text-slate-300">Transaction: {txHash}</p>}
        {error && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
        {paid && <p className="rounded-lg bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-200">Payment verified. Your booking is marked paid.</p>}
      </div>
      <footer className="border-t border-white/10 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {txHash && !paid ? <button type="button" disabled={busy} onClick={() => void retryVerify()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin"/>}Verify payment</button>
        : <button type="button" disabled={!consent || busy || paid} onClick={() => void pay()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin"/>}{busy ? 'Waiting for wallet…' : paid ? 'Payment verified' : 'Approve & pay with BSC-USD'}</button>}
        <p className="mt-2 text-center text-[11px] text-slate-500">Wallet approval and payment are separate on-chain transactions.</p>
      </footer>
    </section>
  </div>;
}

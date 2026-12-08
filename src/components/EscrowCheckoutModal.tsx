import React, { useState } from 'react';
import { Check, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { formatCurrencyCents } from '../utils/marketplace';

interface EscrowCheckoutModalProps {
  open: boolean;
  amountCents: number;
  serviceTotalCents: number;
  platformFeeCents: number;
  serviceLabel: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function EscrowCheckoutModal({ open, amountCents, serviceTotalCents, platformFeeCents, serviceLabel, busy = false, onClose, onConfirm }: EscrowCheckoutModalProps) {
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  if (!open) return null;

  const confirm = async () => {
    if (!consent || busy) return;
    setError('');
    try { await onConfirm(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to open secure checkout.'); }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="escrow-checkout-title">
      <section className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-300 sm:hidden" />
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Whop-verified payment</p><h2 id="escrow-checkout-title" className="mt-1 text-lg font-bold text-slate-950">Booking Payment Confirmation</h2></div>
          <button onClick={onClose} aria-label="Close checkout" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>
        <div className="space-y-5 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            {['Service Delivered', 'Pay via Whop', 'Seller Paid'].map((label, index) => <div key={label} className="relative">
              {index > 0 && <span className="absolute right-1/2 top-4 -z-0 h-px w-full bg-slate-200" />}
              <span className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${index === 0 ? 'bg-emerald-50 text-emerald-700' : index === 1 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{index === 0 ? <Check className="h-4 w-4" /> : index + 1}</span>
              <span className="mt-2 block text-[10px] font-medium leading-tight text-slate-600">{label}</span>
            </div>)}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Service</p><p className="mt-1 text-sm font-semibold text-slate-900">{serviceLabel}</p>
            <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-600">Service Total</span><strong className="tabular-nums text-slate-950">{formatCurrencyCents(serviceTotalCents)}</strong></div>
              <div className="flex justify-between"><span className="text-slate-600">Platform fee</span><strong className="tabular-nums text-slate-700">{formatCurrencyCents(platformFeeCents)}</strong></div>
              <div className="flex justify-between border-t border-slate-200 pt-2"><span className="font-semibold text-slate-800">Total due</span><strong className="tabular-nums text-slate-950">{formatCurrencyCents(amountCents)}</strong></div>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-800"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /><p>Your service has been delivered. After you approve and pay through Whop, Oryveka verifies the payment and initiates the seller transfer, subject to Whop's payment and payout rules.</p></div>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /><span>I agree to Oryveka's <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 underline">Terms</a> and <a href="/refund-policy" target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 underline">Escrow &amp; Refund Policy</a>.</span></label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        </div>
        <footer className="border-t border-slate-100 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button disabled={!consent || busy} onClick={() => void confirm()} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"><LockKeyhole className="h-4 w-4" />{busy ? 'Opening secure checkout…' : 'Approve & Pay'}</button>
          <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-slate-400"><Check className="h-3 w-3" />Payment processed and verified by Whop</p>
        </footer>
      </section>
    </div>
  );
}

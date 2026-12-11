import React, { useState } from 'react';

interface EscrowCheckoutModalProps {
  open: boolean;
  bookingId: string;
  amountCents: number;
  serviceTotalCents: number;
  platformFeeCents: number;
  serviceLabel: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payCurrency: string) => Promise<void>;
}

export function EscrowCheckoutModal({
  open,
  serviceTotalCents,
  serviceLabel,
  busy = false,
  onClose,
  onConfirm,
}: EscrowCheckoutModalProps) {
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  if (!open) return null;

  const grossCents = Math.max(0, Math.round(serviceTotalCents));
  const platformFeeCents = Math.round(grossCents * 0.15);
  const creatorShareCents = grossCents - platformFeeCents;
  const money = (cents: number) => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const confirm = async () => {
    if (!consent || busy) return;
    setError('');
    try {
      await onConfirm('usd');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to open Stripe checkout.');
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="stripe-checkout-title">
      <section className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white text-slate-950 shadow-2xl sm:rounded-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Stripe secure checkout</p>
            <h2 id="stripe-checkout-title" className="mt-1 text-lg font-bold">Review service payment</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close checkout" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">✕</button>
        </header>
        <div className="space-y-4 px-5 py-5">
          <div>
            <p className="text-xs text-slate-500">Service</p>
            <p className="mt-1 text-sm font-semibold">{serviceLabel}</p>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex justify-between gap-4"><span className="text-slate-600">Total charged</span><strong>{money(grossCents)}</strong></div>
            <div className="flex justify-between gap-4"><span className="text-slate-600">Creator receives (85%)</span><strong>{money(creatorShareCents)}</strong></div>
            <div className="flex justify-between gap-4"><span className="text-slate-600">SKILVRA fee (15%)</span><strong>{money(platformFeeCents)}</strong></div>
          </div>
          <p className="rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-800">You will continue to Stripe to enter your payment details. The creator's share is transferred to their connected Stripe account; bank payout timing and any Stripe processing or currency-conversion fees are handled separately by Stripe.</p>
          <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-slate-700">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"/>
            <span>I have reviewed the total and the 85% creator / 15% SKILVRA split, and agree to the service payment terms.</span>
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        </div>
        <footer className="border-t border-slate-100 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button type="button" disabled={!consent || busy || grossCents < 100} onClick={() => void confirm()} className="flex h-[52px] w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Opening Stripe checkout…' : 'Continue to Stripe'}
          </button>
          <p className="mt-2 text-center text-[11px] text-slate-400">Payment is processed securely by Stripe.</p>
        </footer>
      </section>
    </div>
  );
}

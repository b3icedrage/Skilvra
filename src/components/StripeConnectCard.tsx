import React, { useState } from 'react';
import type { User } from 'firebase/auth';

interface Props {
  user: User | null;
}

export function StripeConnectCard({ user }: Props) {
  const [countryCode, setCountryCode] = useState('US');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const startOnboarding = async () => {
    if (!user) {
      setError('Sign in to connect your creator payout account.');
      return;
    }
    const country = countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) {
      setError('Enter a valid two-letter country code, such as US or GB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/stripe/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ countryCode: country }),
      });
      const data = await response.json().catch(() => ({})) as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error || 'Unable to start Stripe onboarding.');
      window.location.assign(data.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to connect Stripe right now.');
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-indigo-400/20 bg-[#151C2C] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-300">Creator payments</p>
          <h2 className="mt-1 text-lg font-bold">Connect Stripe</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">Connect your own Stripe account to receive the 85% creator share from paid bookings. Stripe handles identity verification and bank payouts.</p>
        </div>
        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">15% SKILVRA fee</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block text-xs font-semibold text-slate-300">
          Your Stripe account country
          <input value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase().slice(0, 2))} maxLength={2} autoCapitalize="characters" placeholder="US" className="mt-2 h-11 w-full rounded-lg border border-white/15 bg-[#0B0F19] px-3 text-sm font-medium text-white outline-none focus:border-indigo-400"/>
          <span className="mt-1 block font-normal text-slate-500">Use the two-letter ISO country code for the person or business that owns the Stripe account.</span>
        </label>
        <button type="button" disabled={busy || !user} onClick={() => void startOnboarding()} className="h-11 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? 'Opening Stripe…' : 'Connect Stripe'}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
    </section>
  );
}

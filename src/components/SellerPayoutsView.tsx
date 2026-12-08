import React, { useEffect, useMemo, useState } from 'react';
import { loadWhopElements } from '@whop/embedded-components-vanilla-js';
import { Elements, PayoutsSession, VerifyElement, AddPayoutMethodElement, BalanceElement, WithdrawButtonElement, WithdrawalsElement } from '@whop/embedded-components-react-js';
import type { User } from 'firebase/auth';
import { formatCurrencyCents } from '../utils/marketplace';

function SellerPayoutEmbed({ companyId, user, onRefresh }: { companyId: string; user: User; onRefresh: () => Promise<void> }) {
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const elements = useMemo(() => loadWhopElements({ environment }), [environment]);
  const getToken = async () => {
    const idToken = await user.getIdToken();
    const response = await fetch('/api/whop/seller/token', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + idToken },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) throw new Error(data.error || 'Could not open Whop payout session.');
    setEnvironment(data.environment === 'production' ? 'production' : 'sandbox');
    return data.token as string;
  };
  return (
    <Elements elements={elements}>
      <PayoutsSession token={getToken} companyId={companyId} redirectUrl={window.location.origin + '/?tab=payouts'}>
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-zinc-950">Whop payout balance</h2>
                <p className="mt-1 text-xs text-zinc-600">This is the balance Whop currently makes available for withdrawal.</p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                {environment === 'sandbox' ? 'Sandbox testing' : 'Production'}
              </span>
            </div>
            <div className="mt-4 rounded-lg bg-zinc-50 p-4">
              <BalanceElement fallback={<p className="text-sm text-zinc-500">Loading Whop balance…</p>} />
            </div>
            <div className="mt-4">
              <WithdrawButtonElement fallback={<p className="text-sm text-zinc-500">Loading withdrawal options…</p>} />
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">Identity verification</h2>
            <p className="mb-3 mt-1 text-xs text-zinc-600">Whop securely collects and reviews identity information.</p>
            <VerifyElement options={{ includeControls: true, onVerificationSubmitted: async () => { await onRefresh(); } }} />
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">Payout method</h2>
            <p className="mb-3 mt-1 text-xs text-zinc-600">Add a bank account or another payout method Whop supports for your verified country.</p>
            <AddPayoutMethodElement />
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">Whop withdrawal history</h2>
            <WithdrawalsElement fallback={<p className="text-sm text-zinc-500">Loading withdrawal history…</p>} />
          </div>
        </div>
      </PayoutsSession>
    </Elements>
  );
}
export function SellerPayoutsView({ user }: { user: User | null }) {
  const [country, setCountry] = useState('KE');
  const [companyId, setCompanyId] = useState('');
  const [status, setStatus] = useState('not_started');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [diagnostic, setDiagnostic] = useState<{
    id?: string; route?: string; stage?: string; file?: string; line?: number | null;
    function?: string; httpStatus?: number; passed?: string[]; failed?: string; nextAction?: string;
  } | null>(null);
  const [ledger, setLedger] = useState<{ earnedCents: number; reservedCents: number; availableCents: number; history: Array<{ id: string; amountCents: number; status: string; createdAt: string | null }> } | null>(null);

  const authorizedFetch = async (path: string, body?: unknown, method: 'GET' | 'POST' = 'POST') => {
    if (!user) throw new Error('Sign in to set up seller payouts.');
    const token = await user.getIdToken();
    const response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const failure = new Error(data.error || `Request failed (HTTP ${response.status}). Response was not valid JSON or did not include an error message.`) as Error & { diagnostics?: typeof diagnostic };
      failure.diagnostics = data.diagnostics ?? {
        id: `HTTP-${Date.now().toString(36)}`,
        route: path,
        stage: 'HTTP response / route handling',
        file: 'api/whop/[...path].ts or deployed route handler',
        line: null,
        function: 'authorizedFetch',
        httpStatus: response.status,
        passed: ['Browser request was sent.', `Server returned HTTP ${response.status}.`],
        failed: data.error || 'Server did not return a structured diagnostic.',
        nextAction: 'Check Vercel deployment status and server runtime logs for this route.',
      };
      throw failure;
    }
    return data;
  };

  const setup = async () => {
    setBusy(true); setError(''); setDiagnostic(null);
    try {
      const data = await authorizedFetch('/api/whop/seller/onboard', { country });
      setCompanyId(String(data.companyId));
      await syncStatus(String(data.companyId));
    } catch (e) {
      const failure = e as Error & { diagnostics?: typeof diagnostic };
      setError(failure.message || 'Could not connect Whop.');
      setDiagnostic(failure.diagnostics ?? null);
    } finally { setBusy(false); }
  };

  const syncStatus = async (_companyId?: string) => {
    const data = await authorizedFetch('/api/whop/seller/status');
    setCompanyId(String(data.companyId || _companyId || ''));
    setStatus(String(data.status || 'not_started'));
    setVerified(Boolean(data.verified));
  };

  const refreshLedger = async () => {
    const data = await authorizedFetch('/api/whop/seller/withdrawal', undefined, 'GET');
    setLedger(data);
  };


  useEffect(() => {
    if (!user || !companyId) return;
    void refreshLedger().catch((e) => setError(e instanceof Error ? e.message : 'Could not load seller balance.'));
  }, [companyId, user?.uid]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        await syncStatus();
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not load payout status.';
        if (active && !message.toLowerCase().includes('no connected seller account')) setError(message);
      }
    })();
    return () => { active = false; };
  }, [user?.uid]);

  return (
    <section className="mx-auto max-w-[900px] space-y-6 px-6 py-10">
      <div className="border-b border-zinc-200 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-950">Seller payouts</h1>
        <p className="mt-1 text-sm text-zinc-600">Connect a Whop seller account, complete identity checks and add a withdrawal method.</p>
      </div>
      {!user ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">Sign in to connect a seller payout account.</div>
      ) : !companyId ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-6">
          <label className="block text-xs font-medium text-zinc-700">Seller's country</label>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="mt-2 w-full max-w-xs rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900">
            <option value="KE">Kenya</option>
            <option value="US">United States</option>
            <option value="GB">United Kingdom</option>
            <option value="NG">Nigeria</option>
            <option value="UG">Uganda</option>
            <option value="TZ">Tanzania</option>
            <option value="ZA">South Africa</option>
            <option value="IN">India</option>
            <option value="PH">Philippines</option>
          </select>
          <button type="button" onClick={() => void setup()} disabled={busy} className="mt-4 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? 'Connecting...' : 'Connect Whop payouts'}
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-zinc-500">Connected Whop account</p>
                <p className="font-mono text-sm text-zinc-900">{companyId}</p>
                <p className="mt-1 text-xs text-zinc-600">Verification: {status}</p>
              </div>
              <button type="button" onClick={() => void syncStatus()} disabled={busy} className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 disabled:opacity-50">
                Refresh verification
              </button>
            </div>
            {verified && <p className="mt-3 text-xs font-semibold text-emerald-700">Whop identity verification is approved.</p>}
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-base font-bold text-zinc-950">Oryveka earnings ledger</h2><p className="mt-1 text-xs text-zinc-600">Booking earnings recorded by Oryveka; this is separate from your withdrawable Whop balance.</p></div>
              <button type="button" onClick={() => void refreshLedger()} className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700">Refresh</button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-zinc-50 p-3"><p className="text-xs text-zinc-500">Transferred booking earnings</p><p className="mt-1 text-xl font-bold text-zinc-950">{formatCurrencyCents(ledger?.earnedCents ?? 0)}</p></div>
              <div className="rounded-lg bg-zinc-50 p-3"><p className="text-xs text-zinc-500">Previously reserved</p><p className="mt-1 text-xl font-bold text-zinc-950">{formatCurrencyCents(ledger?.reservedCents ?? 0)}</p></div>
              <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Recorded available earnings</p><p className="mt-1 text-xl font-bold text-emerald-900">{formatCurrencyCents(ledger?.availableCents ?? 0)}</p></div>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-zinc-500">Use the Whop withdrawal control below to choose an amount and confirm a withdrawal. Whop's displayed balance and eligibility rules determine what can actually be withdrawn.</p>
          </div>
          <SellerPayoutEmbed companyId={companyId} user={user} onRefresh={syncStatus} />
        </>
      )}
      {error && (
        <div className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-950" role="alert">
          <p className="text-sm font-semibold">{error}</p>
          {diagnostic ? (
            <div className="space-y-2 text-xs">
              <p><strong>Diagnostic:</strong> {diagnostic.id || 'No ID'} · HTTP {diagnostic.httpStatus ?? 'unknown'}</p>
              <p><strong>Route:</strong> {diagnostic.route || 'unknown'}</p>
              <p><strong>Failed stage:</strong> {diagnostic.stage || 'unknown'}</p>
              <p><strong>Source:</strong> {diagnostic.file || 'not reported'}{diagnostic.line ? `:${diagnostic.line}` : ' (line unavailable)'} · {diagnostic.function || 'unknown function'}</p>
              {Boolean(diagnostic.passed?.length) && <div><strong>Passed checks:</strong><ul className="ml-5 list-disc">{diagnostic.passed?.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
              <p><strong>Failed check:</strong> {diagnostic.failed || error}</p>
              <p><strong>Next action:</strong> {diagnostic.nextAction || 'Inspect the route and server logs.'}</p>
            </div>
          ) : <p className="text-xs">No structured diagnostic was returned. Check the matching Vercel request log.</p>}
        </div>
      )}
      <p className="text-xs leading-5 text-zinc-500">After buyer payment is verified, Getrich1 transfers the seller's share to this connected Whop account. The seller can then withdraw using the payout method enabled by Whop. Availability and approval depend on Whop's verification and country rules.</p>
    </section>
  );
}

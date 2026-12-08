import React, { useMemo, useState } from 'react';
import { Activity, BadgeCheck, CalendarDays, CircleDollarSign, Flag, Search, ShieldCheck, Users, XCircle } from 'lucide-react';
import type { ProviderProfile, ServiceBooking } from '../utils/marketplace';

interface Props {
  providers: ProviderProfile[];
  bookings: ServiceBooking[];
  isAdmin: boolean;
  onSetProviderActive: (providerId: string, active: boolean) => Promise<void>;
  onSetProviderVerified: (providerId: string, verified: boolean) => Promise<void>;
}

export function MarketplaceOperations({ providers, bookings, isAdmin, onSetProviderActive, onSetProviderVerified }: Props) {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const stats = useMemo(() => ({
    providers: providers.length,
    active: providers.filter((p) => p.isActive).length,
    verified: providers.filter((p) => p.isVerified).length,
    bookings: bookings.length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    pending: bookings.filter((b) => b.status === 'pending').length,
    volume: bookings.filter((b) => b.paymentStatus === 'paid').reduce((sum, b) => sum + b.subtotalCents, 0),
  }), [providers, bookings]);
  const filtered = providers.filter((p) => [p.fullName, p.headline, p.location, p.category].join(' ').toLowerCase().includes(search.toLowerCase()));
  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed.'); }
    finally { setBusyId(''); }
  };

  if (!isAdmin) return <section className="mx-auto max-w-3xl px-5 py-16 text-center"><ShieldCheck className="mx-auto mb-4 h-10 w-10 text-indigo-300"/><h1 className="text-2xl font-bold text-white">Admin access required</h1><p className="mt-2 text-sm text-slate-400">This workspace is restricted to authorized marketplace administrators.</p></section>;

  return <section className="mx-auto w-full max-w-7xl px-4 py-8 text-slate-100 sm:px-6">
    <div className="mb-7 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.22em] text-indigo-300">Marketplace operations</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Admin control center</h1><p className="mt-1 text-sm text-slate-400">Monitor activity and manage provider trust and listing status.</p></div><span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">Administrator session</span></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        {label:'Providers',value:stats.providers,Icon:Users},
        {label:'Active listings',value:stats.active,Icon:Activity},
        {label:'Verified profiles',value:stats.verified,Icon:BadgeCheck},
        {label:'Bookings',value:stats.bookings,Icon:CalendarDays},
        {label:'Pending requests',value:stats.pending,Icon:Flag},
        {label:'Completed bookings',value:stats.completed,Icon:ShieldCheck},
        {label:'Paid booking volume',value:new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',maximumFractionDigits:0}).format(stats.volume/100),Icon:CircleDollarSign},
      ].map(({label,value,Icon})=><div key={label} className="rounded-2xl border border-white/10 bg-[#151C2C] p-4"><Icon className="mb-3 h-5 w-5 text-indigo-300"/><p className="text-xs text-slate-400">{label}</p><p className="mt-1 text-2xl font-bold text-white">{value}</p></div>)}
    </div>
    <div className="mt-8 rounded-2xl border border-white/10 bg-[#151C2C] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Provider moderation</h2><p className="text-xs text-slate-400">Verify identity only after an independent review. Suspend listings without deleting provider records.</p></div><div className="relative w-full sm:w-72"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search providers" className="w-full rounded-xl border border-white/10 bg-[#0B0F19] py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-indigo-400"/></div></div>
      {error && <p role="alert" className="mb-3 rounded-lg border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}
      <div className="space-y-2">{filtered.map((p)=><article key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#0B0F19]/70 p-3"><div className="min-w-0"><p className="truncate font-semibold text-white">{p.fullName}</p><p className="truncate text-xs text-slate-400">{p.headline} · {p.location}</p><div className="mt-1 flex flex-wrap gap-2 text-[11px]"><span className={p.isActive?'text-emerald-300':'text-rose-300'}>{p.isActive?'Active':'Suspended'}</span><span className={p.isVerified?'text-indigo-300':'text-slate-500'}>{p.isVerified?'Identity verified':'Not verified'}</span></div></div><div className="flex flex-wrap gap-2"><button disabled={busyId===p.id} onClick={()=>void run(p.id,()=>onSetProviderVerified(p.id,!p.isVerified))} className="rounded-lg border border-indigo-400/25 px-3 py-2 text-xs font-semibold text-indigo-200 disabled:opacity-50">{p.isVerified?'Revoke badge':'Mark verified'}</button><button disabled={busyId===p.id} onClick={()=>void run(p.id,()=>onSetProviderActive(p.id,!p.isActive))} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50">{p.isActive?'Suspend':'Reactivate'}</button></div></article>)}
      {filtered.length===0 && <p className="py-8 text-center text-sm text-slate-500">No providers match that search.</p>}</div>
    </div>
    <div className="mt-5 rounded-2xl border border-amber-400/15 bg-amber-400/5 p-4 text-sm text-amber-100"><div className="flex items-center gap-2 font-semibold"><XCircle className="h-4 w-4"/>Operational safeguards</div><p className="mt-1 text-xs leading-5 text-amber-100/75">This dashboard reports booking records, not a live Whop balance. Provider verification is an administrative decision and must follow a real identity-review process. Payment status and payouts remain controlled by the existing server-side Whop verification flow.</p></div>
  </section>;
}

import React, { useMemo } from 'react';
import { ArrowUpRight, BadgeCheck, BriefcaseBusiness, ChartNoAxesCombined, Clock3, Wallet } from 'lucide-react';
import type { User } from 'firebase/auth';
import { SellerPayoutsView } from './SellerPayoutsView';
import { StripeConnectCard } from './StripeConnectCard';
import { formatCurrencyCents, SUBSCRIPTION_PLANS, type ServiceBooking, type WhopPlanId } from '../utils/marketplace';

interface ProviderDashboardProps {
  user: User | null;
  bookings: ServiceBooking[];
  currentUserId: string;
  planId: WhopPlanId;
  onMarkDelivered: (bookingId: string, expiresAt: Date) => Promise<void>;
  onRetryPayout: (bookingId: string) => Promise<void>;
  onUpgrade: () => void;
}

export function ProviderDashboard({ user, bookings, currentUserId, planId, onMarkDelivered, onRetryPayout, onUpgrade }: ProviderDashboardProps) {
  const ownBookings = useMemo(() => bookings.filter((booking) => booking.providerOwnerId === currentUserId && !booking.providerId.startsWith('seed_')), [bookings, currentUserId]);
  const paidBookings = ownBookings.filter((booking) => booking.paymentStatus === 'paid');
  const paidVolumeCents = paidBookings.reduce((sum, booking) => sum + booking.totalCents, 0);
  const estimatedNetCents = paidBookings.reduce((sum, booking) => sum + Math.max(0, booking.subtotalCents - booking.platformFeeCents), 0);
  const pendingConfirmationCents = paidBookings.filter((booking) => booking.status === 'delivered').reduce((sum, booking) => sum + Math.max(0, booking.subtotalCents - booking.platformFeeCents), 0);
  const confirmedEarningsCents = paidBookings.filter((booking) => booking.status === 'completed').reduce((sum, booking) => sum + Math.max(0, booking.subtotalCents - booking.platformFeeCents), 0);
  const payoutProcessingCents = paidBookings.filter((booking) => booking.payoutStatus === 'processing').reduce((sum, booking) => sum + Math.max(0, booking.subtotalCents - booking.platformFeeCents), 0);
  const completed = ownBookings.filter((booking) => booking.status === 'completed').length;
  const activeBookings = ownBookings.filter((booking) => !['completed', 'cancelled'].includes(booking.status));
  const completionRate = ownBookings.length ? Math.round((completed / ownBookings.length) * 100) : 0;
  const plan = SUBSCRIPTION_PLANS[planId];
  const monthly = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const amount = paidBookings.filter((booking) => booking.createdAtIso.startsWith(key)).reduce((sum, booking) => sum + booking.totalCents, 0);
    return { label: date.toLocaleDateString(undefined, { month: 'short' }), amount };
  }), [paidBookings]);
  const peak = Math.max(1, ...monthly.map((month) => month.amount));

  return (
    <section className="min-h-screen bg-[#0B0F19] px-4 py-6 text-[#F8FAFC] sm:px-6 lg:py-9">
      <div className="mx-auto max-w-[1240px] space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-300">Provider studio</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Business dashboard</h1><p className="mt-1 text-sm text-slate-400">A clear view of your bookings, completed work and paid booking volume.</p></div><span className="rounded-full border border-indigo-400/25 bg-indigo-400/10 px-3 py-1.5 text-xs font-semibold text-indigo-200">{plan.name} plan</span></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <article className="rounded-2xl border border-white/10 bg-[#151C2C] p-4"><div className="flex items-center justify-between text-xs text-slate-400"><span>Paid booking volume</span><Wallet className="h-4 w-4 text-indigo-300"/></div><p className="mt-3 text-xl font-bold tabular-nums">{formatCurrencyCents(paidVolumeCents)}</p><p className="mt-1 text-[11px] text-slate-500">Confirmed paid bookings</p></article>
          <article className="rounded-2xl border border-white/10 bg-[#151C2C] p-4"><div className="flex items-center justify-between text-xs text-slate-400"><span>Estimated seller share</span><ChartNoAxesCombined className="h-4 w-4 text-pink-300"/></div><p className="mt-3 text-xl font-bold tabular-nums">{formatCurrencyCents(estimatedNetCents)}</p><p className="mt-1 text-[11px] text-slate-500">Before external taxes or withdrawal fees</p></article>
          <article className="rounded-2xl border border-white/10 bg-[#151C2C] p-4"><div className="flex items-center justify-between text-xs text-slate-400"><span>Active bookings</span><BriefcaseBusiness className="h-4 w-4 text-indigo-300"/></div><p className="mt-3 text-xl font-bold tabular-nums">{activeBookings.length}</p><p className="mt-1 text-[11px] text-slate-500">{ownBookings.length} total bookings</p></article>
          <article className="rounded-2xl border border-white/10 bg-[#151C2C] p-4"><div className="flex items-center justify-between text-xs text-slate-400"><span>Completion rate</span><BadgeCheck className="h-4 w-4 text-emerald-300"/></div><p className="mt-3 text-xl font-bold tabular-nums">{completionRate}%</p><p className="mt-1 text-[11px] text-slate-500">{completed} completed jobs</p></article>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
          <section className="rounded-2xl border border-white/10 bg-[#151C2C] p-5"><div className="flex items-center justify-between"><div><h2 className="font-bold">Paid booking activity</h2><p className="mt-1 text-xs text-slate-400">Last six calendar months · based on booking records</p></div><ChartNoAxesCombined className="h-5 w-5 text-indigo-300"/></div><div className="mt-6 grid h-40 grid-cols-6 items-end gap-3">{monthly.map((month) => <div key={month.label} className="flex h-full flex-col items-center justify-end gap-2"><div className="flex h-full w-full items-end rounded-t-lg bg-[#0B0F19]"><div title={formatCurrencyCents(month.amount)} className="w-full rounded-t-lg bg-gradient-to-t from-indigo-600 to-pink-500 transition-all" style={{height: `${Math.max(month.amount ? 8 : 2, month.amount / peak * 100)}%`}}/></div><span className="text-[10px] text-slate-500">{month.label}</span></div>)}</div><p className="mt-4 text-[11px] leading-5 text-slate-500">This is recorded booking volume, not a live withdrawable balance. Unpaid bookings are excluded.</p></section>
          <section className="rounded-2xl border border-white/10 bg-[#151C2C] p-5"><h2 className="font-bold">Payout overview</h2><p className="mt-1 text-xs text-slate-400">Booking-based estimates; not a live wallet ledger.</p><div className="mt-5 space-y-3"><div className="flex items-center justify-between gap-3"><span className="text-xs text-slate-400">Awaiting buyer confirmation</span><strong className="tabular-nums">{formatCurrencyCents(pendingConfirmationCents)}</strong></div><div className="flex items-center justify-between gap-3"><span className="text-xs text-slate-400">Buyer-confirmed earnings</span><strong className="tabular-nums text-emerald-300">{formatCurrencyCents(confirmedEarningsCents)}</strong></div><div className="flex items-center justify-between gap-3"><span className="text-xs text-slate-400">Payout processing</span><strong className="tabular-nums">{formatCurrencyCents(payoutProcessingCents)}</strong></div></div><button type="button" disabled title="Payout requests unlock when the secure Skilvra wallet ledger is enabled." className="mt-5 w-full cursor-not-allowed rounded-xl bg-white/10 px-4 py-3 text-sm font-bold text-slate-500">Payout requests not enabled yet</button><button type="button" onClick={() => document.getElementById('nowpayments-payout-controls')?.scrollIntoView({behavior:'smooth'})} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-slate-300 hover:bg-white/5">Manage payout wallet</button><button type="button" onClick={onUpgrade} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-slate-300 hover:bg-white/5">Manage membership · {plan.bookingFeePercent}% booking fee</button></section>
        </div>
        <StripeConnectCard user={user} />
        <div id="nowpayments-payout-controls" className="rounded-2xl border border-white/10 bg-[#151C2C] p-5 sm:p-6"><div><h2 className="text-lg font-bold">Payout destination</h2><p className="mt-1 text-sm text-slate-400">Connect and validate the wallet address and network where future Skilvra payouts should be sent.</p></div><div className="mt-5"><SellerPayoutsView user={user}/></div></div>
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#151C2C]"><div className="border-b border-white/10 px-5 py-4"><h2 className="font-bold">Active bookings</h2><p className="mt-1 text-xs text-slate-400">Only bookings assigned to your provider account appear here.</p></div>{activeBookings.length===0?<p className="px-5 py-10 text-center text-sm text-slate-400">No active bookings yet.</p>:<div className="divide-y divide-white/[0.07]">{activeBookings.map((booking)=><article key={booking.id} className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_auto_auto] md:items-center"><div className="min-w-0"><p className="truncate text-sm font-semibold">{booking.clientName||'Client'} · {booking.taskSummary}</p><p className="mt-1 text-xs text-slate-400">{booking.scheduledDate} · {booking.timeSlot} · Gross {formatCurrencyCents(booking.totalCents)} · Net {formatCurrencyCents(Math.max(0,booking.subtotalCents-booking.platformFeeCents))}</p></div><span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${booking.paymentStatus==='paid'?'bg-emerald-400/10 text-emerald-300':'bg-amber-400/10 text-amber-200'}`}>{booking.paymentStatus==='paid'?'Payment received':booking.status}</span><div className="flex flex-col gap-2 sm:flex-row"><button disabled={booking.status!=='confirmed'} onClick={()=>void onMarkDelivered(booking.id,new Date(Date.now()+7*86400000))} className="min-h-10 rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600 px-4 text-xs font-semibold text-white disabled:opacity-40">Mark service delivered</button>{booking.paymentStatus==='paid'&&booking.payoutStatus!=='paid'&&<button onClick={()=>void onRetryPayout(booking.id)} className="min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-300">Retry payout</button>}</div></article>)}</div>}</div>
        <p className="flex items-start gap-2 text-xs leading-5 text-slate-500"><Clock3 className="mt-0.5 h-4 w-4 shrink-0"/>Buyer confirmation records completion, but does not itself send crypto. The five-hour payout review and withdrawals will remain disabled until Skilvra's server-side ledger, reservation checks and payout execution are implemented and tested.</p>
      </div>
    </section>
  );
}

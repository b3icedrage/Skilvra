import React, { useMemo, useState } from 'react';
import { BriefcaseBusiness, Clock3, MapPin, Monitor, Plus, Send, Users } from 'lucide-react';
import { WalletConnect } from './WalletConnect';

export type BuyerRequestMode = 'online' | 'physical' | 'both';
export interface BuyerRequest {
  id: string;
  buyerId: string;
  buyerName: string;
  title: string;
  description: string;
  category: string;
  serviceMode: BuyerRequestMode;
  budgetCents?: number;
  status: 'open' | 'closed';
  createdAt: string;
}
export interface BuyerRequestOffer {
  id: string;
  requestId: string;
  buyerId: string;
  sellerId: string;
  sellerName: string;
  message: string;
  priceCents?: number;
  createdAt: string;
}
interface RequestsViewProps {
  requests: BuyerRequest[];
  offers: BuyerRequestOffer[];
  currentUserId: string;
  currentUserName: string;
  role: 'buyer' | 'seller';
  onCreateRequest: (request: Omit<BuyerRequest, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  onSendOffer: (request: BuyerRequest, message: string, priceCents?: number) => Promise<void>;
}
const categories = ['Engineering & Web', 'Design & Brand', 'Home & Trades', 'Coaching & Wellness', 'Photography & Media', 'Operations & Finance', 'Other'];
const modeLabel: Record<BuyerRequestMode, string> = { online: 'Online', physical: 'In person', both: 'Online or in person' };

export function RequestsView({ requests, offers, currentUserId, currentUserName, role, onCreateRequest, onSendOffer }: RequestsViewProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [serviceMode, setServiceMode] = useState<BuyerRequestMode>('both');
  const [budget, setBudget] = useState('');
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const visibleRequests = useMemo(() => requests.filter((request) => request.status === 'open' || request.buyerId === currentUserId), [requests, currentUserId]);
  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 5 || description.trim().length < 20) { setError('Add a title (at least 5 characters) and a description (at least 20 characters).'); return; }
    setBusy(true); setError('');
    try {
      await onCreateRequest({ buyerId: currentUserId, buyerName: currentUserName, title: title.trim(), description: description.trim(), category, serviceMode, ...(budget.trim() && Number.isFinite(Number(budget)) && Number(budget) > 0 ? { budgetCents: Math.round(Number(budget) * 100) } : {}) });
      setTitle(''); setDescription(''); setBudget(''); setCreating(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not publish your request.'); }
    finally { setBusy(false); }
  };
  return <section className="min-h-screen bg-[#0B0F19] px-4 py-8 text-[#F8FAFC] sm:px-6"><div className="mx-auto max-w-4xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-5"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Skilvra marketplace</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight">Buyer Requests</h1><p className="mt-1 text-sm text-slate-400">Tell professionals what you need and receive offers.</p></div>{role === 'buyer' && <div className="flex flex-wrap items-center gap-2"><WalletConnect /><button type="button" onClick={() => setCreating((v) => !v)} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white"><Plus className="h-4 w-4"/>{creating ? 'Close form' : 'Post a request'}</button></div>}</header>
    {creating && role === 'buyer' && <form onSubmit={submitRequest} className="space-y-4 rounded-2xl border border-indigo-400/25 bg-[#151C2C] p-5"><h2 className="text-lg font-bold">What do you need help with?</h2><label className="block text-xs font-semibold text-slate-300">Request title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="e.g. Build a website for my shop" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-3 text-sm text-white"/></label><label className="block text-xs font-semibold text-slate-300">Describe the work<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1500} required rows={4} placeholder="Explain what you need, important details and expected outcome..." className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-3 text-sm text-white"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-slate-300">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-3 text-sm text-white">{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="block text-xs font-semibold text-slate-300">Budget (USD, optional)<input type="number" min="1" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 150" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-3 text-sm text-white"/></label></div><fieldset><legend className="mb-2 text-xs font-semibold text-slate-300">How should the work be done?</legend><div className="grid gap-2 sm:grid-cols-3">{(['online','physical','both'] as BuyerRequestMode[]).map((mode) => <label key={mode} className={`cursor-pointer rounded-xl border p-3 text-sm ${serviceMode === mode ? 'border-indigo-400 bg-indigo-500/10 text-white' : 'border-white/10 text-slate-300'}`}><input type="radio" name="requestMode" value={mode} checked={serviceMode === mode} onChange={() => setServiceMode(mode)} className="mr-2 accent-indigo-500"/>{modeLabel[mode]}</label>)}</div></fieldset>{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Publishing…' : 'Publish request'}</button></form>}
    {error && !creating && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    {visibleRequests.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 bg-[#151C2C] px-6 py-12 text-center"><Users className="mx-auto h-8 w-8 text-indigo-300"/><h2 className="mt-3 font-bold">No open requests yet</h2><p className="mt-1 text-sm text-slate-400">{role === 'buyer' ? 'Post the first request and let professionals come to you.' : 'New buyer requests will appear here.'}</p></div> : <div className="space-y-3">{visibleRequests.map((request) => { const own = request.buyerId === currentUserId; const requestOffers = offers.filter((offer) => offer.requestId === request.id); return <article key={request.id} className="rounded-2xl border border-white/10 bg-[#151C2C] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-indigo-400/10 px-2.5 py-1 text-[10px] font-bold text-indigo-200">{request.category}</span><span className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-bold text-slate-300">{modeLabel[request.serviceMode]}</span>{own && <span className="text-[10px] font-bold text-emerald-300">YOUR REQUEST</span>}</div><h2 className="mt-3 text-lg font-bold">{request.title}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{request.description}</p></div></div><div className="mt-4 flex flex-wrap items-center gap-4 border-t border-white/[0.07] pt-3 text-xs text-slate-400"><span className="inline-flex items-center gap-1"><BriefcaseBusiness className="h-3.5 w-3.5"/>{request.buyerName}</span><span className="inline-flex items-center gap-1">{request.serviceMode === 'online' ? <Monitor className="h-3.5 w-3.5"/> : <MapPin className="h-3.5 w-3.5"/>}{modeLabel[request.serviceMode]}</span>{request.budgetCents && <span>Budget: ${(request.budgetCents / 100).toFixed(2)}</span>}<span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5"/>{new Date(request.createdAt).toLocaleDateString()}</span></div>
      {own && requestOffers.length > 0 && <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-3"><h3 className="text-sm font-bold">Offers ({requestOffers.length})</h3>{requestOffers.map((offer) => <div key={offer.id} className="rounded-xl bg-[#0B0F19] p-3"><div className="flex justify-between gap-2 text-sm font-semibold"><span>{offer.sellerName}</span>{offer.priceCents ? <span>${(offer.priceCents / 100).toFixed(2)}</span> : null}</div><p className="mt-1 text-sm text-slate-300">{offer.message}</p></div>)}</div>}
      {!own && role === 'seller' && <form onSubmit={async (e) => { e.preventDefault(); const message = (drafts[request.id] ?? '').trim(); if (message.length < 10) { setError('Your offer message must be at least 10 characters.'); return; } setBusy(true); setError(''); try { const price = Number(prices[request.id]); await onSendOffer(request, message, Number.isFinite(price) && price > 0 ? Math.round(price * 100) : undefined); setDrafts((v) => ({...v, [request.id]: ''})); } catch (e) { setError(e instanceof Error ? e.message : 'Could not send your offer.'); } finally { setBusy(false); } }} className="mt-4 space-y-2 border-t border-white/[0.07] pt-3"><label className="block text-xs font-semibold text-slate-300">Your offer message<textarea value={drafts[request.id] ?? ''} onChange={(e) => setDrafts((v) => ({...v, [request.id]: e.target.value}))} maxLength={800} rows={2} placeholder="Explain how you can help…" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white"/></label><div className="flex flex-wrap gap-2"><input type="number" min="1" step="0.01" value={prices[request.id] ?? ''} onChange={(e) => setPrices((v) => ({...v, [request.id]: e.target.value}))} placeholder="Your price (USD, optional)" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white"/><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5"/>Send offer</button></div></form>}
    </article>; })}</div>}
  </div></section>;
}

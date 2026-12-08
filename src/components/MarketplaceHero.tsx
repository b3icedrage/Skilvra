import React from 'react';
import { ArrowRight, Globe2, MapPin, Search, Sparkles } from 'lucide-react';
import type { DirectoryFilters } from '../utils/marketplace';

interface MarketplaceHeroProps {
  filters: DirectoryFilters;
  onFiltersChange: (next: DirectoryFilters) => void;
  providerCount: number;
  onOpenServices: (mode: 'online' | 'physical') => void;
}

export function MarketplaceHero({ filters, onFiltersChange, providerCount, onOpenServices }: MarketplaceHeroProps) {
  const modes = [
    { value: 'all', label: 'Everywhere' },
    { value: 'online', label: 'Online / Remote' },
    { value: 'physical', label: 'In-person / Local' },
  ] as const;

  return (
    <section aria-labelledby="marketplace-hero-title" className="oryveka-hero relative isolate overflow-hidden text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-24 -top-40 h-[32rem] w-[32rem] rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute -bottom-64 left-[12%] h-[30rem] w-[30rem] rounded-full bg-teal-700/15 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.10),transparent_58%)]" />
      </div>
      <div className="relative mx-auto max-w-[1240px] px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-bold tracking-[0.16em] text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" /> YOUR SERVICES. YOUR WORLD.
          </div>
          <h1 id="marketplace-hero-title" className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Find the right person for every job.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-guild-100/75 sm:text-base">
            Discover talented professionals online or find trusted services near you.
          </p>
        </div>

        <form
          className="mx-auto mt-9 max-w-4xl rounded-3xl border border-white/10 bg-[#17262B]/95 p-3 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-4"
          onSubmit={(event) => { event.preventDefault(); onOpenServices(filters.serviceMode === 'physical' ? 'physical' : 'online'); }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block rounded-2xl border border-guild-700 bg-[#0B151A]/80 px-4 py-3.5 transition-colors focus-within:border-emerald-400/70">
              <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-guild-400">What service do you need?</span>
              <span className="flex items-center gap-2.5">
                <Search className="h-4 w-4 shrink-0 text-emerald-400" />
                <input value={filters.query} onChange={(event) => onFiltersChange({ ...filters, query: event.target.value })} placeholder="e.g. website design, plumbing" className="min-w-0 w-full bg-transparent text-sm text-white outline-none placeholder:text-guild-500" />
              </span>
            </label>
            <label className="block rounded-2xl border border-guild-700 bg-[#0B151A]/80 px-4 py-3.5 transition-colors focus-within:border-emerald-400/70">
              <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-guild-400">Where do you need it?</span>
              <span className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-emerald-400" />
                <input value={filters.location ?? ''} onChange={(event) => onFiltersChange({ ...filters, location: event.target.value })} placeholder="City, town or area" className="min-w-0 w-full bg-transparent text-sm text-white outline-none placeholder:text-guild-500" />
              </span>
            </label>
          </div>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl border border-guild-700 bg-[#0B151A] p-1" aria-label="Service location">
              {modes.map((mode) => (
                <button key={mode.value} type="button" aria-pressed={filters.serviceMode === mode.value} onClick={() => onFiltersChange({ ...filters, serviceMode: mode.value, ...(mode.value === 'online' ? { location: '', userLat: undefined, userLng: undefined } : {}) })} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${filters.serviceMode === mode.value ? 'bg-emerald-400 text-guild-950 shadow-sm' : 'text-guild-400 hover:text-white'}`}>
                  {mode.label}
                </button>
              ))}
            </div>
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#06251D] transition-colors hover:bg-emerald-300">
              Explore services <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 text-center text-[11px] text-guild-500">Browse professionals and compare services before you sign up.</p>
        </form>

        <div className="mx-auto mt-5 grid max-w-4xl gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => onOpenServices('online')} className={`group flex items-center gap-4 rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${filters.serviceMode === 'online' ? 'border-emerald-400/50 bg-emerald-400/10' : 'border-white/10 bg-[#173D32]/75 hover:border-emerald-400/35'}`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300"><Globe2 className="h-6 w-6" /></span>
            <span className="min-w-0"><span className="block text-sm font-bold text-white">Online services</span><span className="mt-1 block text-xs text-[#B7D9CC]">Hire talent worldwide</span></span>
            <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-emerald-300 transition-transform group-hover:translate-x-1" />
          </button>
          <button type="button" onClick={() => onOpenServices('physical')} className={`group flex items-center gap-4 rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${filters.serviceMode === 'physical' ? 'border-emerald-400/50 bg-emerald-400/10' : 'border-white/10 bg-[#24343B]/75 hover:border-emerald-400/35'}`}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300"><MapPin className="h-6 w-6" /></span>
            <span className="min-w-0"><span className="block text-sm font-bold text-white">Local services</span><span className="mt-1 block text-xs text-[#B7C7C6]">Find people nearby</span></span>
            <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-emerald-300 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
        <p className="mt-6 text-center text-xs text-guild-500">{providerCount.toLocaleString()} professional profiles to explore</p>
      </div>
    </section>
  );
}

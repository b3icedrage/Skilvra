import React from 'react';
import { MapPin, Search } from 'lucide-react';

interface MobileSearchCardProps {
  query: string;
  location: string;
  serviceMode: 'all' | 'online' | 'physical';
  onQueryChange: (value: string) => void;
  onLocationChange: (value: string) => void;
  onServiceModeChange: (value: 'online' | 'physical') => void;
  onSubmit: () => void;
}

export function MobileSearchCard({ query, location, serviceMode, onQueryChange, onLocationChange, onServiceModeChange, onSubmit }: MobileSearchCardProps) {
  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-slate-800 bg-[#131B2E] p-3 text-slate-50 shadow-xl shadow-black/10">
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }} className="space-y-2.5">
        <label className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0B111E]/70 px-3">
          <Search className="h-4 w-4 shrink-0 text-emerald-400" />
          <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="What service do you need?" aria-label="What service do you need?" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-500" />
        </label>
        <div className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0B111E]/70 px-3">
          <MapPin className="h-4 w-4 shrink-0 text-emerald-400" />
          <input value={location} onChange={(event) => onLocationChange(event.target.value)} placeholder="Nairobi, Kenya" aria-label="Service location" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-500" />
          <div className="flex shrink-0 rounded-full border border-slate-700 bg-slate-900 p-0.5" role="group" aria-label="Service type">
            <button type="button" onClick={() => onServiceModeChange('online')} aria-pressed={serviceMode !== 'physical'} className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${serviceMode !== 'physical' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>Online</button>
            <button type="button" onClick={() => onServiceModeChange('physical')} aria-pressed={serviceMode === 'physical'} className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${serviceMode === 'physical' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>In-Person</button>
          </div>
        </div>
        <button type="submit" className="w-full rounded-xl bg-[#10B981] py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400 focus-visible:outline-offset-2">Find Services</button>
      </form>
    </section>
  );
}

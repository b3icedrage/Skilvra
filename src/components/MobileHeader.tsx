import React, { useState } from 'react';
import { Search, X, UserRound } from 'lucide-react';

interface MobileHeaderProps {
  userName?: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenAccount: () => void;
}

export function MobileHeader({ userName, searchQuery, onSearchChange, onOpenAccount }: MobileHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const initials = userName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0B0F19]/95 px-4 py-3 text-slate-50 shadow-sm backdrop-blur-md md:hidden">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <a href="/explore" aria-label="Guildwork home" className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-pink-600 text-lg font-black text-white shadow-[0_0_22px_rgba(99,102,241,0.28)]">G</span>
          <span className="truncate text-lg font-extrabold tracking-tight text-white">Guildwork</span>
        </a>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setSearchOpen((open) => !open)} aria-label={searchOpen ? 'Close search' : 'Open search'} aria-expanded={searchOpen} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#151C2C] text-slate-200 transition hover:border-indigo-400/60 hover:text-indigo-200">
            {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
          <button type="button" onClick={onOpenAccount} aria-label="Open account" className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-indigo-400/40 bg-[#151C2C] text-sm font-bold text-indigo-200">
            {initials || <UserRound className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {searchOpen && (
        <form className="absolute inset-x-0 top-full border-b border-white/10 bg-[#0B0F19] p-3 shadow-xl" onSubmit={(event) => { event.preventDefault(); setSearchOpen(false); }}>
          <label htmlFor="guildwork-mobile-header-search" className="sr-only">Search services</label>
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#151C2C] px-3">
            <Search className="h-4 w-4 shrink-0 text-indigo-300" />
            <input id="guildwork-mobile-header-search" autoFocus value={searchQuery} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search services or providers..." className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-500" />
            {searchQuery && <button type="button" onClick={() => onSearchChange('')} aria-label="Clear search" className="text-xs text-slate-400">Clear</button>}
          </div>
        </form>
      )}
    </header>
  );
}

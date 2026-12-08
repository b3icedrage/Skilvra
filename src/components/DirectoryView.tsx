import React, { useEffect } from 'react';
import { Globe2, MapPinned, Sparkles } from 'lucide-react';
import { MarketplaceHero } from './MarketplaceHero';
import { TrustSidebar } from './TrustSidebar';
import { ServiceCard } from './ServiceCard';
import {
  SERVICE_CATEGORIES,
  type DirectoryFilters,
  type ProviderProfile,
  type ServiceCategory,
} from '../utils/marketplace';

interface DirectoryViewProps {
  providers: ProviderProfile[];
  filteredProviders: ProviderProfile[];
  filters: DirectoryFilters;
  onFiltersChange: (next: DirectoryFilters) => void;
  onUserLocationDetected: (lat: number, lng: number) => void;
  onSelectProvider: (provider: ProviderProfile) => void;
  onBecomePro: () => void;
  pageMode?: 'home' | 'online' | 'local';
  onNavigateHome?: () => void;
  onOpenServices: (mode: 'online' | 'physical') => void;
}

const DIGITAL_CATEGORIES: ServiceCategory[] = ['Engineering & Web', 'Design & Brand', 'Photography & Media', 'Operations & Finance'];
const LOCAL_CATEGORIES: ServiceCategory[] = ['Home & Trades', 'Coaching & Wellness'];

export function DirectoryView({
  providers,
  filteredProviders,
  filters,
  onFiltersChange,
  onUserLocationDetected,
  onSelectProvider,
  onBecomePro,
  pageMode = 'home',
  onNavigateHome,
  onOpenServices,
}: DirectoryViewProps) {
  useEffect(() => {
    if (pageMode === 'online' && filters.serviceMode !== 'online') {
      onFiltersChange({ ...filters, serviceMode: 'online', location: '', userLat: undefined, userLng: undefined, category: 'All' });
    } else if (pageMode === 'local' && filters.serviceMode !== 'physical') {
      onFiltersChange({ ...filters, serviceMode: 'physical', category: 'All' });
    }
  }, [pageMode]);

  const handleFiltersChange = (next: DirectoryFilters) => {
    onFiltersChange(next);
    if (next.serviceMode === 'physical' && !Number.isFinite(next.userLat) && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => onUserLocationDetected(position.coords.latitude, position.coords.longitude),
        () => { /* Manual area search remains available when permission is denied. */ },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    }
  };

  const resetFilters = () => onFiltersChange({
    query: '',
    location: '',
    minRating: 0,
    serviceMode: 'all',
    category: 'All',
    maxRate: 500,
    sortBy: 'recommended',
  });

  const setCategory = (category: 'All' | ServiceCategory) => {
    onFiltersChange({ ...filters, category });
    if (pageMode === 'home') document.getElementById('directory-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  const hasActiveFilters = Boolean(
    filters.query.trim() ||
    (filters.location ?? '').trim() ||
    (filters.minRating ?? 0) > 0 ||
    filters.serviceMode !== 'all' ||
    filters.category !== 'All' ||
    filters.maxRate < 500
  );

  return (
    <div className="min-h-screen bg-guild-950 pb-16 text-white">
      {pageMode === 'home' ? (
        <MarketplaceHero filters={filters} onFiltersChange={handleFiltersChange} providerCount={providers.filter((provider) => provider.isActive).length} onOpenServices={onOpenServices} />
      ) : (
        <section className="border-b border-guild-700 bg-gradient-to-b from-[#10251F] to-guild-950">
          <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
            <button type="button" onClick={onNavigateHome} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-200 hover:text-indigo-100">← Back to Oryveka home</button>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">{pageMode === 'online' ? 'Worldwide talent marketplace' : 'Professionals near you'}</p>
            <h1 className="mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl">{pageMode === 'online' ? 'Find online services' : 'Find local services near you'}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-guild-300 sm:text-base">{pageMode === 'online' ? 'Hire skilled designers, developers, marketers and specialists from anywhere in the world.' : 'Discover trusted tradespeople and in-person professionals serving your area.'}</p>
          </div>
        </section>
      )}

      {pageMode === 'home' && <section aria-label="Explore service types" className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Two ways to get it done</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Find help that fits the job</h2>
          </div>
          <button type="button" onClick={() => setCategory('All')} className="text-sm font-semibold text-indigo-200 hover:text-indigo-100">Browse all services →</button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <button type="button" onClick={() => handleFiltersChange({ ...filters, serviceMode: 'online', location: '', userLat: undefined, userLng: undefined, category: 'All' })} className={`group rounded-3xl border p-6 text-left transition-all hover:-translate-y-1 hover:shadow-xl ${filters.serviceMode === 'online' ? 'border-indigo-400/60 bg-gradient-to-r from-indigo-600 to-pink-600/10' : 'border-guild-700 bg-guild-900 hover:border-indigo-400/35'}`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-gradient-to-r from-indigo-600 to-pink-600/10 text-indigo-200"><Globe2 className="h-5 w-5" /></span>
            <span className="mt-5 block text-lg font-bold text-white">Digital &amp; Remote</span>
            <span className="mt-2 block max-w-md text-sm leading-6 text-guild-400">Hire designers, developers, marketers, consultants and other specialists who can work from anywhere.</span>
            <span className="mt-5 block text-xs font-bold text-indigo-200">Explore remote services →</span>
            <span className="mt-5 flex flex-wrap gap-2">{DIGITAL_CATEGORIES.map((category) => <span key={category} onClick={(event) => { event.stopPropagation(); setCategory(category); }} className="rounded-full border border-guild-700 bg-guild-950/80 px-2.5 py-1 text-[11px] text-guild-400">{category}</span>)}</span>
          </button>
          <button type="button" onClick={() => handleFiltersChange({ ...filters, serviceMode: 'physical', location: '', category: 'All' })} className={`group rounded-3xl border p-6 text-left transition-all hover:-translate-y-1 hover:shadow-xl ${filters.serviceMode === 'physical' ? 'border-indigo-400/60 bg-gradient-to-r from-indigo-600 to-pink-600/10' : 'border-guild-700 bg-guild-900 hover:border-indigo-400/35'}`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-gradient-to-r from-indigo-600 to-pink-600/10 text-indigo-200"><MapPinned className="h-5 w-5" /></span>
            <span className="mt-5 block text-lg font-bold text-white">In-Person &amp; Local</span>
            <span className="mt-2 block max-w-md text-sm leading-6 text-guild-400">Find tradespeople, home services, coaches and local professionals who can come to you.</span>
            <span className="mt-5 block text-xs font-bold text-indigo-200">Explore local services →</span>
            <span className="mt-5 flex flex-wrap gap-2">{LOCAL_CATEGORIES.map((category) => <span key={category} onClick={(event) => { event.stopPropagation(); setCategory(category); }} className="rounded-full border border-guild-700 bg-guild-950/80 px-2.5 py-1 text-[11px] text-guild-400">{category}</span>)}</span>
          </button>
        </div>
      </section>}

      {pageMode === 'home' && <section aria-labelledby="popular-categories-heading" className="mx-auto max-w-[1240px] px-5 pb-12 sm:px-8">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Explore what you need</p>
            <h2 id="popular-categories-heading" className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Popular categories</h2>
          </div>
          <button type="button" onClick={() => setCategory('All')} className="text-sm font-semibold text-indigo-200 hover:text-indigo-100">View all →</button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <button type="button" onClick={() => setCategory('Design & Brand')} className="group overflow-hidden rounded-2xl border border-guild-700 bg-guild-900 text-left transition-all hover:-translate-y-1 hover:border-indigo-400/40">
            <div className="relative aspect-[16/10] overflow-hidden"><img src="https://images.unsplash.com/photo-1558655146-9f40138edfeb?auto=format&fit=crop&w=700&q=80" alt="Creative design workspace" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#0B151A]/70 to-transparent" /></div>
            <span className="block px-3 py-3 text-sm font-semibold text-white">Design & Creative</span>
          </button>
          <button type="button" onClick={() => setCategory('Home & Trades')} className="group overflow-hidden rounded-2xl border border-guild-700 bg-guild-900 text-left transition-all hover:-translate-y-1 hover:border-indigo-400/40">
            <div className="relative aspect-[16/10] overflow-hidden"><img src="https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=700&q=80" alt="Home electrical installation" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#0B151A]/70 to-transparent" /></div>
            <span className="block px-3 py-3 text-sm font-semibold text-white">Home Services</span>
          </button>
          <button type="button" onClick={() => setCategory('Engineering & Web')} className="group overflow-hidden rounded-2xl border border-guild-700 bg-guild-900 text-left transition-all hover:-translate-y-1 hover:border-indigo-400/40">
            <div className="relative aspect-[16/10] overflow-hidden"><img src="https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=700&q=80" alt="Developer working at a computer" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#0B151A]/70 to-transparent" /></div>
            <span className="block px-3 py-3 text-sm font-semibold text-white">Technology</span>
          </button>
          <button type="button" onClick={() => setCategory('Operations & Finance')} className="group overflow-hidden rounded-2xl border border-guild-700 bg-guild-900 text-left transition-all hover:-translate-y-1 hover:border-indigo-400/40">
            <div className="relative aspect-[16/10] overflow-hidden"><img src="https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=700&q=80" alt="Professional home cleaning" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#0B151A]/70 to-transparent" /></div>
            <span className="block px-3 py-3 text-sm font-semibold text-white">Cleaning & Support</span>
          </button>
        </div>
      </section>}

      <section id="directory-catalog" aria-labelledby="directory-heading" className="mx-auto max-w-[1240px] scroll-mt-24 px-5 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">{pageMode === 'online' ? 'Oryveka online directory' : pageMode === 'local' ? 'Oryveka local directory' : 'Oryveka directory'}</p>
            <h2 id="directory-heading" className="mt-2 text-2xl font-bold tracking-tight text-white">{pageMode === 'online' ? 'Browse worldwide online professionals' : pageMode === 'local' ? 'Browse local professionals' : 'Browse available professionals'}</h2>
          </div>
          <p className="text-xs text-guild-400">{filters.serviceMode === 'physical' && Number.isFinite(filters.userLat) ? 'Nearby providers · within 30 km' : filters.serviceMode === 'online' ? 'Worldwide online providers' : ''} {filteredProviders.length} matching {filteredProviders.length === 1 ? 'provider' : 'providers'}</p>
        </div>

        <div className={`grid items-start gap-6 ${pageMode === 'home' ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
        <div className="min-w-0">
        <div className="mb-7 rounded-3xl border border-guild-700 bg-guild-900 p-4 sm:p-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCategory('All')} className={`rounded-full px-3.5 py-2 text-xs font-bold ${filters.category === 'All' ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-guild-950' : 'border border-guild-700 bg-guild-950 text-guild-400 hover:text-white'}`}>All categories</button>
            {SERVICE_CATEGORIES.map((category) => <button key={category} type="button" onClick={() => setCategory(category)} className={`rounded-full px-3.5 py-2 text-xs font-semibold ${filters.category === category ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-guild-950' : 'border border-guild-700 bg-guild-950 text-guild-400 hover:text-white'}`}>{category}</button>)}
          </div>
          <div className="mt-4 grid gap-3 border-t border-guild-700 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-guild-400">Delivery
              <select value={filters.serviceMode} onChange={(event) => handleFiltersChange({ ...filters, serviceMode: event.target.value as DirectoryFilters['serviceMode'], ...(event.target.value === 'online' ? { location: '', userLat: undefined, userLng: undefined } : {}) })} className="mt-1.5 w-full rounded-xl border border-guild-700 bg-guild-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">
                <option value="all">Online and local</option><option value="online">Online / Remote</option><option value="physical">In-person / Local</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-guild-400">Maximum hourly rate
              <select value={filters.maxRate} onChange={(event) => onFiltersChange({ ...filters, maxRate: Number(event.target.value) })} className="mt-1.5 w-full rounded-xl border border-guild-700 bg-guild-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">
                <option value={500}>Any price</option><option value={50}>Up to $50/hr</option><option value={100}>Up to $100/hr</option><option value={140}>Up to $140/hr</option><option value={175}>Up to $175/hr</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-guild-400">Minimum rating
              <select value={filters.minRating ?? 0} onChange={(event) => onFiltersChange({ ...filters, minRating: Number(event.target.value) })} className="mt-1.5 w-full rounded-xl border border-guild-700 bg-guild-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">
                <option value={0}>Any rating</option><option value={4}>4.0+ stars</option><option value={4.5}>4.5+ stars</option><option value={4.8}>4.8+ stars</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-guild-400">Sort by
              <select value={filters.sortBy} onChange={(event) => onFiltersChange({ ...filters, sortBy: event.target.value as DirectoryFilters['sortBy'] })} className="mt-1.5 w-full rounded-xl border border-guild-700 bg-guild-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">
                <option value="recommended">Recommended</option><option value="rating">Top rated</option><option value="rate_asc">Lowest price</option><option value="rate_desc">Highest price</option>
              </select>
            </label>
          </div>
          {hasActiveFilters && <div className="mt-3 flex justify-end"><button type="button" onClick={resetFilters} className="text-xs font-bold text-indigo-200 hover:text-indigo-100">Clear all filters</button></div>}
        </div>

        {filteredProviders.length ? (
          <div data-testid="provider-grid" className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredProviders.map((provider) => <ServiceCard key={provider.id} provider={provider} onSelect={onSelectProvider} />)}
          </div>
        ) : (
          <div className="rounded-3xl border border-guild-700 bg-guild-900 px-6 py-14 text-center">
            <h3 className="text-lg font-bold text-white">No matching services yet</h3>
            <p className="mt-2 text-sm text-guild-400">Try a broader search, a different location, or a higher price limit.</p>
            <button type="button" onClick={resetFilters} className="mt-5 rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600 px-4 py-2.5 text-xs font-bold text-guild-950">Reset filters</button>
          </div>
        )}
        </div>
        {pageMode === 'home' && <TrustSidebar />}
        </div>
      </section>

      {pageMode === 'home' && <section className="mx-auto mt-12 max-w-[1240px] px-5 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-guild-700 bg-guild-900 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-indigo-200"><Sparkles className="h-3.5 w-3.5" />For independent professionals</div>
            <h2 className="mt-2 text-xl font-bold text-white">Turn your skills into booked work.</h2>
            <p className="mt-1 text-sm text-guild-400">Create a profile and reach customers looking for your service.</p>
          </div>
          <button type="button" onClick={onBecomePro} className="shrink-0 rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600 px-5 py-3 text-sm font-bold text-guild-950 hover:bg-emerald-300">Become a Provider</button>
        </div>
      </section>}
    </div>
  );
}

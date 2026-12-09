import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, CheckCircle2, Compass, ShieldCheck, Star, BadgeCheck, LockKeyhole, Award } from 'lucide-react';
import type { ReviewFeedItem } from './ReviewsHomeView';
import { MobileSearchCard } from './MobileSearchCard';
import { type DirectoryFilters, type ProviderProfile, type ServiceCategory } from '../utils/marketplace';

interface DiscoveryFeedProps {
  providers: ProviderProfile[];
  filteredProviders: ProviderProfile[];
  reviews: ReviewFeedItem[];
  filters: DirectoryFilters;
  onFiltersChange: (next: DirectoryFilters) => void;
  onSelectProvider: (provider: ProviderProfile) => void;
  currentUserId: string;
  onEditOwnService: () => void;
  onDeleteOwnService: (providerId: string) => Promise<void>;
}

const categoryChips: { label: string; value: 'All' | ServiceCategory }[] = [
  { label: 'All', value: 'All' },
  { label: 'Web & Tech', value: 'Engineering & Web' },
  { label: 'Design', value: 'Design & Brand' },
  { label: 'Home Repairs', value: 'Home & Trades' },
  { label: 'Cleaning', value: 'Home & Trades' },
  { label: 'Tutoring', value: 'Coaching & Wellness' },
  { label: 'Errands', value: 'Operations & Finance' },
];

const tierClass = {
  starter: 'bg-slate-100 text-slate-700',
  pro: 'border border-indigo-200 bg-indigo-50 text-indigo-700',
  studio: 'border border-amber-200 bg-amber-50 text-amber-800',
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'G';
}

export function DiscoveryFeed({ providers, filteredProviders, reviews, filters, onFiltersChange, onSelectProvider, currentUserId, onEditOwnService, onDeleteOwnService }: DiscoveryFeedProps) {
  // Build the provider -> best review lookup once. The previous per-card filter+sort
  // scanned the entire review feed for every provider (O(providers × reviews)).
  const bestReviewByProvider = useMemo(() => {
    const lookup = new Map<string, ReviewFeedItem>();
    for (const review of reviews) {
      const key = review.providerName.trim().toLowerCase();
      const current = lookup.get(key);
      if (!current || review.rating > current.rating) lookup.set(key, review);
    }
    return lookup;
  }, [reviews]);

  const [savedProviderIds, setSavedProviderIds] = useState<string[]>(() => {
    try {
      const stored = window.localStorage.getItem('guildwork:saved-providers');
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('guildwork:saved-providers', JSON.stringify(savedProviderIds));
    } catch {
      // Saving is an enhancement; private browsing or storage limits should not break discovery.
    }
  }, [savedProviderIds]);

  const toggleSavedProvider = (providerId: string) => {
    setSavedProviderIds((current) => current.includes(providerId)
      ? current.filter((id) => id !== providerId)
      : [...current, providerId]);
  };

  const visibleProviders = showSavedOnly
    ? filteredProviders.filter((provider) => savedProviderIds.includes(provider.id))
    : filteredProviders;
  const setMode = (mode: 'online' | 'physical') => onFiltersChange({
    ...filters,
    serviceMode: mode,
    location: mode === 'online' ? '' : filters.location,
    userLat: mode === 'online' ? undefined : filters.userLat,
    userLng: mode === 'online' ? undefined : filters.userLng,
  });

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-50 md:bg-[#0B0F19] md:text-[#F8FAFC]">
      <section className="oryveka-hero px-4 pb-5 pt-7 text-center md:hidden">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-300">Guildwork marketplace</p>
        <h1 className="mx-auto max-w-sm text-2xl font-bold leading-tight text-slate-50">Hire Trusted Talent, Online or at Your Doorstep</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-5 text-slate-400">Find skilled professionals for digital projects and everyday tasks. Compare real reviews and book with confidence.</p>
        <div className="mt-5">
          <MobileSearchCard
            query={filters.query}
            location={filters.location ?? ''}
            serviceMode={filters.serviceMode}
            onQueryChange={(query) => onFiltersChange({ ...filters, query })}
            onLocationChange={(location) => onFiltersChange({ ...filters, location })}
            onServiceModeChange={setMode}
            onSubmit={() => onFiltersChange({ ...filters, serviceMode: filters.serviceMode === 'all' ? 'online' : filters.serviceMode })}
          />
        </div>
      </section>

      <div className="sticky top-16 z-30 border-b border-slate-800 bg-[#0B0F19]/95 backdrop-blur md:top-16 md:border-slate-200 md:bg-[#0B0F19]/95">
        <div className="mx-auto max-w-[1440px] px-4 pt-3 sm:px-6 md:pt-3">
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-full border border-slate-800 bg-[#151C2C] p-1 md:hidden">
            <button type="button" onClick={() => setMode('online')} aria-pressed={filters.serviceMode !== 'physical'} className={`rounded-full px-2 py-2 text-xs font-semibold transition ${filters.serviceMode !== 'physical' ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-slate-950 shadow-sm' : 'text-slate-400'}`}>Digital &amp; Remote</button>
            <button type="button" onClick={() => setMode('physical')} aria-pressed={filters.serviceMode === 'physical'} className={`rounded-full px-2 py-2 text-xs font-semibold transition ${filters.serviceMode === 'physical' ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-slate-950 shadow-sm' : 'text-slate-400'}`}>In-Person &amp; Local</button>
          </div>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto pb-3 md:mx-0 md:mt-0">
            {categoryChips.map((chip) => (
              <button key={chip.label} type="button" onClick={() => onFiltersChange({ ...filters, category: chip.value })} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors md:px-4 ${filters.category === chip.value ? 'border-emerald-500 bg-gradient-to-r from-indigo-600 to-pink-600 text-slate-950 md:border-indigo-600 md:bg-indigo-600 md:text-white' : 'border-slate-700 bg-[#151C2C] text-slate-300 hover:border-emerald-500/60 md:border-slate-200 md:bg-white md:text-slate-600 md:hover:border-slate-300'}`}>{chip.label}</button>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1440px] px-4 py-6 pb-28 sm:px-6 sm:py-8 md:pb-8">
        <div className="mb-6 hidden flex-col gap-3 sm:flex-row sm:items-end sm:justify-between md:flex">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">Service feed</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Find a service. Book with confidence.</h2>
            <p className="mt-1 text-sm text-slate-500">Browse service posts from professionals and see customer ratings.</p>
          </div>
        </div>

        <section aria-label="Guildwork payment guarantee" className="mb-5 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-[#0D2927] to-[#131B2E] p-4 shadow-lg shadow-black/10 md:mb-6 md:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600/15 text-indigo-200"><ShieldCheck className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">Guildwork Guarantee: Safe Payments (Powered by Whop)</h2>
              <p className="mt-1 text-xs leading-5 text-slate-300">Payments are processed and verified through Whop. Review the work and approve delivery before payment is collected.</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
            <div className="flex flex-col items-center gap-1 text-center"><BadgeCheck className="h-4 w-4 text-indigo-200" /><span className="text-[10px] font-semibold leading-4 text-slate-200">Identity Verified</span></div>
            <div className="flex flex-col items-center gap-1 text-center"><LockKeyhole className="h-4 w-4 text-indigo-200" /><span className="text-[10px] font-semibold leading-4 text-slate-200">Secure Payments</span></div>
            <div className="flex flex-col items-center gap-1 text-center"><Award className="h-4 w-4 text-indigo-200" /><span className="text-[10px] font-semibold leading-4 text-slate-200">Expert Vetted</span></div>
          </div>
        </section>

        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white md:text-[#F8FAFC]">Service feed</h2>
            <p className="mt-0.5 text-xs text-slate-400 md:text-slate-500">{visibleProviders.length} matching · {savedProviderIds.length} saved</p>
          </div>
          <button type="button" onClick={() => setShowSavedOnly((current) => !current)} aria-pressed={showSavedOnly} className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${showSavedOnly ? 'border-indigo-400 bg-gradient-to-r from-indigo-600 to-pink-600 text-slate-950' : 'border-slate-700 bg-[#151C2C] text-slate-200 hover:border-emerald-500/60 md:border-slate-300 md:bg-white md:text-slate-700'}`}>
            <Bookmark className="h-3.5 w-3.5" /> {showSavedOnly ? 'Showing saved' : 'Saved providers'} {savedProviderIds.length > 0 && <span className="rounded-full bg-black/10 px-1.5 py-0.5">{savedProviderIds.length}</span>}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
          {visibleProviders.map((provider) => {
            const isOwnService = Boolean(currentUserId) && provider.ownerId === currentUserId;
            const review = bestReviewByProvider.get(provider.fullName.trim().toLowerCase());
            const tier = provider.whopPlanTier ?? 'starter';
            return (
              <article key={provider.id} className="group overflow-hidden rounded-2xl border border-slate-800 bg-[#151C2C] text-left shadow-sm transition hover:border-emerald-500/40 hover:shadow-lg md:rounded-xl md:border-slate-200 md:bg-white md:hover:border-slate-200"><button type="button" onClick={() => { if (!isOwnService) onSelectProvider(provider); }} className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500">
                <div className="min-h-[104px] bg-slate-900 p-4 text-white md:bg-slate-800">
                  <p className="text-sm leading-relaxed text-slate-100">{review ? `“${review.comment}”` : '“A client review will appear here once this provider has received verified feedback.”'}</p>
                  {review && <p className="mt-2 text-[11px] font-medium text-slate-400 md:text-slate-300">— {review.reviewerName}</p>}
                </div>
                <div className="flex items-center gap-3 px-4 pb-2 pt-4">
                  {provider.avatarUrl ? <img src={provider.avatarUrl} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-xl object-cover md:h-14 md:w-14" /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-sm font-bold text-indigo-200 md:bg-slate-100 md:text-slate-600 md:h-14 md:w-14">{initials(provider.fullName)}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-white md:text-slate-950">{provider.fullName}</span>
                      {provider.isVerified && <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-pink-600/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200 md:bg-emerald-50 md:text-indigo-200"><CheckCircle2 className="h-3 w-3" />Verified</span>}
                    </span>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tierClass[tier]}`}>{tier}</span>
                    <span className="mt-1 block truncate text-xs text-slate-400 md:text-slate-500">{provider.headline}</span>
                  </span>
                </div>
                <div className="px-4 py-2">
                  <div className="flex items-center gap-1 text-xs"><span className="flex text-amber-500">{Array.from({ length: 5 }, (_, i) => <Star key={i} className={`h-3.5 w-3.5 ${i < Math.round(provider.rating) ? 'fill-current' : ''}`} />)}</span><span className="ml-1 font-semibold text-slate-100 md:text-slate-800">{provider.rating.toFixed(1)}</span><span className="text-slate-500">({provider.ratingCount ?? provider.completedBookings} reviews)</span><span className="ml-auto text-right text-xs font-semibold text-white md:text-[#F8FAFC]">Starting ${provider.hourlyRate}</span></div>
                  <p className="mt-2 line-clamp-2 text-sm font-semibold text-slate-100 md:text-[#F8FAFC]">{provider.headline}</p>
                  <p className="mt-1 text-xs text-slate-400 md:text-slate-500">{provider.location || (provider.serviceMode === 'online' ? 'Remote' : 'Location not listed')}</p>
                </div>
                {!isOwnService && <div className="px-4 pb-4 pt-2"><span className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 md:bg-slate-100 md:text-slate-700"><ShieldCheck className="h-4 w-4 text-indigo-300" />View service & book</span></div>}
              </button>
              {isOwnService ? (
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 px-4 py-3 md:border-slate-100">
                  <button type="button" onClick={onEditOwnService} className="min-h-10 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500">Edit Service</button>
                  <button type="button" onClick={() => void onDeleteOwnService(provider.id).catch((error) => window.alert(error instanceof Error ? error.message : 'Could not delete service.'))} className="min-h-10 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20">Delete Service</button>
                </div>
              ) : (
                <div className="flex items-center justify-between border-t border-slate-800/80 px-4 py-3 md:border-slate-100">
                  <span className="text-[11px] text-slate-400 md:text-slate-500">Keep this professional on your shortlist</span>
                  <button type="button" onClick={() => toggleSavedProvider(provider.id)} aria-pressed={savedProviderIds.includes(provider.id)} aria-label={savedProviderIds.includes(provider.id) ? `Remove ${provider.fullName} from saved providers` : `Save ${provider.fullName}`} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${savedProviderIds.includes(provider.id) ? 'bg-gradient-to-r from-indigo-600 to-pink-600/15 text-indigo-200 md:bg-emerald-50 md:text-indigo-200' : 'bg-slate-800 text-slate-200 hover:bg-slate-700 md:bg-slate-100 md:text-slate-700 md:hover:bg-slate-200'}`}>
                    {savedProviderIds.includes(provider.id) ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                    {savedProviderIds.includes(provider.id) ? 'Saved' : 'Save'}
                  </button>
                </div>
              )}
            </article>
            );
          })}
        </div>
        {visibleProviders.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-700 bg-[#151C2C] px-6 py-16 text-center md:border-slate-300 md:bg-white">
            <Compass className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-100 md:text-[#F8FAFC]">{showSavedOnly ? 'No saved providers match these filters' : 'No matching providers yet'}</h2>
            <p className="mt-1 text-sm text-slate-400 md:text-slate-500">{showSavedOnly ? 'Save a professional to build your shortlist, or clear the saved-only view.' : 'Try another category or search term.'}</p>
            {showSavedOnly ? <button type="button" onClick={() => setShowSavedOnly(false)} className="mt-4 rounded-lg bg-gradient-to-r from-indigo-600 to-pink-600 px-4 py-2 text-sm font-semibold text-slate-950">Show all providers</button> : <button type="button" onClick={() => onFiltersChange({ ...filters, query: '', location: '', category: 'All', serviceMode: 'all' })} className="mt-4 rounded-lg bg-gradient-to-r from-indigo-600 to-pink-600 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-gradient-to-r from-indigo-600 to-pink-600 md:bg-indigo-600 md:text-white md:hover:bg-indigo-700">Clear filters</button>}
          </div>
        )}
        <p className="mt-8 text-center text-xs text-slate-500">{providers.filter((provider) => provider.isActive).length} active providers · Reviews shown only when real review records exist</p>
      </main>
    </div>
  );
}

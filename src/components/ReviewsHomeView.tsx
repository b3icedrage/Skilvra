import React from 'react';
import { ArrowUpRight, MessageSquareQuote, Star } from 'lucide-react';

export interface ReviewFeedItem {
  id: string;
  reviewerName: string;
  providerName: string;
  providerHeadline?: string;
  rating: number;
  comment: string;
  createdAt?: string;
  reviewerAvatar?: string;
  providerAvatar?: string;
}

interface ReviewsHomeViewProps {
  reviews: ReviewFeedItem[];
  onExplore: () => void;
}

function initials(name: string) {
  return name.trim().split(/\\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'O';
}

function formatDate(value?: string) {
  if (!value) return 'Customer review';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Customer review' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ReviewsHomeView({ reviews, onExplore }: ReviewsHomeViewProps) {
  return (
    <section className="min-h-[calc(100vh-72px)] bg-[#0B151A] px-4 pb-24 pt-7 text-white sm:px-6 sm:pt-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-7 flex items-center justify-between border-b border-white/10 pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400">Community voices</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Reviews</h1>
            <p className="mt-1 text-sm text-[#9FB1AD]">Real experiences from the Oryveka community.</p>
          </div>
          <button type="button" onClick={onExplore} className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-4 py-2.5 text-xs font-bold text-[#06251D] hover:bg-emerald-300">
            Explore <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        {reviews.length ? (
          <div className="space-y-4">
            {reviews.map((review) => (
              <article key={review.id} className="rounded-2xl border border-white/10 bg-[#142329] p-4 shadow-lg shadow-black/10 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {review.reviewerAvatar ? <img src={review.reviewerAvatar} alt="" loading="lazy" decoding="async" className="h-11 w-11 rounded-full object-cover" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25423D] text-sm font-bold text-emerald-200">{initials(review.reviewerName)}</span>}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{review.reviewerName}</p>
                      <p className="text-xs text-[#91A6A1]">{formatDate(review.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#2A332B] px-2.5 py-1 text-xs font-bold text-amber-300">
                    <Star className="h-3.5 w-3.5 fill-current" /> {review.rating.toFixed(1)}
                  </div>
                </div>
                <p className="mt-4 text-sm leading-7 text-[#E2EBE8]">“{review.comment}”</p>
                <div className="mt-4 flex items-center gap-3 border-t border-white/[0.07] pt-3">
                  {review.providerAvatar ? <img src={review.providerAvatar} alt="" loading="lazy" decoding="async" className="h-8 w-8 rounded-lg object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#20363A] text-emerald-300"><MessageSquareQuote className="h-4 w-4" /></span>}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{review.providerName}</p>
                    {review.providerHeadline && <p className="truncate text-[11px] text-[#91A6A1]">{review.providerHeadline}</p>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#142329] px-6 py-14 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#20363A] text-emerald-300"><MessageSquareQuote className="h-6 w-6" /></span>
            <h2 className="mt-4 text-lg font-bold">Your review feed starts here</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#9FB1AD]">Customer reviews will appear here as soon as they are submitted. We only show real reviews — never made-up testimonials.</p>
            <button type="button" onClick={onExplore} className="mt-5 rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-bold text-[#06251D] hover:bg-emerald-300">Explore services</button>
          </div>
        )}
      </div>
    </section>
  );
}

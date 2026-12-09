import React, { useState } from 'react';
import { ArrowUpRight, BadgeCheck, MapPin, Star, Clock3 } from 'lucide-react';
import type { ProviderProfile } from '../utils/marketplace';
import { formatServiceModeLabel } from '../utils/marketplace';

interface ServiceCardProps {
  provider: ProviderProfile;
  onSelect: (provider: ProviderProfile) => void;
}

export function ServiceCard({ provider, onSelect }: ServiceCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = provider.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  return (
    <article className="group flex h-full flex-col rounded-2xl border border-guild-700/90 bg-guild-900 p-4 shadow-lg shadow-black/10 transition-all duration-200 hover:-translate-y-1 hover:border-indigo-400/45 hover:bg-guild-850 hover:shadow-xl hover:shadow-black/25 sm:p-5">
      <div className="flex items-start gap-3.5">
        {provider.avatarUrl && !imageFailed ? (
          <img src={provider.avatarUrl} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} className="h-14 w-14 shrink-0 rounded-xl border border-guild-700 object-cover" />
        ) : (
          <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-400/10 text-sm font-extrabold text-indigo-200">{initials}</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-extrabold text-white">{provider.fullName}</h3>
            {provider.isVerified === true && (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2 py-0.5 text-[10px] font-bold text-indigo-200" title="Identity verification completed">
                <BadgeCheck className="h-3 w-3" /> Verified Pro
              </span>
            )}
            {provider.isSeed === true && <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">Sample</span>}
          </div>
          <p className="mt-1 line-clamp-2 text-xs font-medium leading-5 text-guild-100/75">{provider.headline}</p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-guild-400"><MapPin className="h-3 w-3 shrink-0 text-indigo-300" />{provider.location}</p>
          {typeof provider.averageResponseHours === "number" && <p className="mt-1 flex items-center gap-1 text-[10px] text-guild-500"><Clock3 className="h-3 w-3 text-indigo-300"/>Usually replies in {provider.averageResponseHours < 1 ? "under an hour" : `${Math.round(provider.averageResponseHours)}h`}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {provider.ratingCount && provider.ratingCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-white"><Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" />{provider.rating.toFixed(1)} <span className="font-normal text-guild-500">({provider.ratingCount})</span></span>
            ) : <span className="text-guild-500">No reviews yet</span>}
            <span className="rounded-full border border-guild-700 px-2 py-1 text-[10px] font-medium text-guild-400">{formatServiceModeLabel(provider.serviceMode)}</span>
          </div>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-xs leading-5 text-guild-400">{provider.bio}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {provider.skills.slice(0, 3).map((skill) => <span key={skill} className="rounded-lg border border-guild-700 bg-guild-950/70 px-2 py-1 text-[10px] text-guild-100/75">{skill}</span>)}
      </div>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-guild-700 pt-4">
        <div className="min-w-0 text-xs">
          {provider.isSeed === true ? <span className="font-medium text-amber-300">Sample listing · metrics not verified</span> : <span className="font-semibold text-guild-100">{provider.completedBookings.toLocaleString()} jobs completed</span>}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-lg font-extrabold tabular-nums text-white">${provider.hourlyRate}<span className="font-sans text-xs font-medium text-guild-400"> / hr</span></p>
          <p className="text-[10px] text-guild-500">Starting rate</p>
        </div>
      </div>
      <button type="button" onClick={() => onSelect(provider)} className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-950/30 transition hover:brightness-110">
        View profile <ArrowUpRight className="h-3.5 w-3.5" />
      </button>
    </article>
  );
}

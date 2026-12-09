import React, { useState } from 'react';
import { X, Star, Calendar, ShieldCheck, ExternalLink, BadgeCheck } from 'lucide-react';
import {
  calculateBookingPricing,
  formatCurrencyCents,
  formatServiceModeLabel,
  validateBookingInput,
  type BookingDeliveryMode,
  type ProviderProfile,
  type ServiceBooking,
} from '../utils/marketplace';

interface ProviderDetailModalProps {
  provider: ProviderProfile | null;
  clientId: string;
  clientName: string;
  clientEmail?: string;
  onClose: () => void;
  onConfirmBooking: (booking: ServiceBooking) => Promise<void>;
  onEditOwnService: () => void;
  onDeleteOwnService: (providerId: string) => Promise<void>;
}

const TIME_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:30 AM',
  '01:00 PM',
  '02:30 PM',
  '04:00 PM',
];

interface CheckoutSessionResponse {
  checkoutId: string;
  mode: 'live' | 'sandbox';
  checkoutUrl?: string;
  verificationToken?: string;
  amountCents: number;
  subtotalCents: number;
  platformFeeCents: number;
  feeRatePercent: number;
}

export function ProviderDetailModal({
  provider,
  clientId,
  clientName,
  clientEmail,
  onClose,
  onConfirmBooking,
  onEditOwnService,
  onDeleteOwnService,
}: ProviderDetailModalProps) {
  const defaultDelivery: BookingDeliveryMode =
    provider?.serviceMode === 'physical' ? 'physical' : 'online';

  const [deliveryMode, setDeliveryMode] = useState<BookingDeliveryMode>(defaultDelivery);
  const [scheduledDate, setScheduledDate] = useState('2026-12-10');
  const [timeSlot, setTimeSlot] = useState('10:00 AM');
  const [durationHours, setDurationHours] = useState(2);
  const [locationDetail, setLocationDetail] = useState('');
  const [taskSummary, setTaskSummary] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [checkoutSession, setCheckoutSession] = useState<CheckoutSessionResponse | null>(null);
  const [imgError, setImgError] = useState(false);

  if (!provider) return null;

  const isOwnService = Boolean(clientId) && provider.ownerId === clientId;

  const activeDeliveryMode: BookingDeliveryMode =
    provider.serviceMode === 'both'
      ? deliveryMode
      : provider.serviceMode === 'physical'
        ? 'physical'
        : 'online';

  const pricing = calculateBookingPricing(
    provider.hourlyRate,
    durationHours,
    provider.whopPlanTier
  );

  const initials = provider.fullName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleStartCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clientId === 'demo_user' || clientId.startsWith('preview_')) {
      setErrors({ form: 'Please sign in with your account before requesting a booking.' });
      return;
    }
    const validationErrors = validateBookingInput({
      scheduledDate,
      timeSlot,
      durationHours,
      taskSummary,
      serviceMode: activeDeliveryMode,
      locationDetail,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const booking: ServiceBooking = {
        id: `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        clientId,
        clientName,
        clientEmail,
        providerId: provider.id,
        providerOwnerId: provider.ownerId,
        providerName: provider.fullName,
        serviceMode: activeDeliveryMode,
        scheduledDate,
        timeSlot,
        durationHours,
        taskSummary: taskSummary.trim(),
        locationDetail: activeDeliveryMode === 'physical'
          ? locationDetail.trim()
          : 'Online delivery',
        subtotalCents: pricing.subtotalCents,
        platformFeeCents: pricing.platformFeeCents,
        totalCents: pricing.totalCents,
        whopCheckoutId: 'pending_payment',
        paymentStatus: 'pending',
        status: 'pending',
        createdAtIso: new Date().toISOString(),
      };
      await onConfirmBooking(booking);
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to send booking request.' });
    } finally {
      setSubmitting(false);
    }
  };


  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="provider-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-[2px] overflow-y-auto"
    >
      <div className="bg-[#151C2C] border border-white/10 rounded-xl max-w-4xl w-full my-8 overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-medium text-slate-400">
              {provider.category}
            </span>
            <span aria-hidden="true" className="text-zinc-300">·</span>
            <span className="text-xs text-slate-400 truncate">
              {formatServiceModeLabel(provider.serviceMode)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="p-2 text-slate-400 hover:text-[#F8FAFC] rounded-lg hover:bg-[#1C263A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Provider Profile Detail */}
          <div className="lg:col-span-7 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-white/10 space-y-6">
            <div className="flex items-start gap-4">
              {provider.avatarUrl && !imgError ? (
                <img
                  src={provider.avatarUrl}
                  alt={provider.fullName}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-16 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-[#1C263A] border border-white/10 flex items-center justify-center shrink-0">
                  <span className="font-display text-base font-semibold text-slate-300">
                    {initials}
                  </span>
                </div>
              )}
              <div>
                <h2
                  id="provider-detail-title"
                  className="text-2xl font-bold tracking-tight text-[#F8FAFC]"
                >
                  {provider.fullName}
                </h2>
                {provider.isVerified === true && <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-1 text-[10px] font-bold text-indigo-200"><BadgeCheck className="h-3 w-3"/>Identity verified</span>}
                <p className="text-sm font-medium text-slate-300 mt-0.5">
                  {provider.headline}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 text-slate-100 font-medium tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-zinc-900 text-slate-100" />
                    {provider.rating.toFixed(1)} ({provider.ratingCount ?? 0} reviews · {provider.completedBookings} completed)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{provider.location}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10">
              <h3 className="text-xs font-semibold text-slate-400 mb-2">
                About &amp; Scope
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {provider.bio}
              </p>
            </div>

            <div className="pt-4 border-t border-white/10">
              <h3 className="text-xs font-semibold text-slate-400 mb-2.5">
                Core Skills
              </h3>
              <div className="flex flex-wrap gap-2">
                {provider.skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2.5 py-1 text-xs font-medium text-slate-200 bg-[#1C263A] border border-white/10 rounded-md"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center gap-2 text-xs text-slate-400">
              <Calendar className="w-4 h-4 text-slate-500" />
              <span>Typical availability: {provider.availability}</span>
            </div>
          </div>

          {/* Owners manage their listing instead of booking their own service. */}
          <div className="lg:col-span-5 p-6 sm:p-8 bg-[#0B0F19]">
            {isOwnService ? (
              <div className="flex h-full flex-col justify-center gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">Your service</p>
                  <h3 className="mt-2 text-xl font-bold text-[#F8FAFC]">Manage your listing</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">You own this service. Edit its details or remove it from the marketplace.</p>
                </div>
                <button type="button" onClick={onEditOwnService} className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500">Edit Service</button>
                <button type="button" onClick={() => void onDeleteOwnService(provider.id).catch((error) => window.alert(error instanceof Error ? error.message : 'Could not delete service.'))} className="w-full rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/20">Delete Service</button>
              </div>
            ) : (
            <>
            <div className="flex items-baseline justify-between mb-6 pb-4 border-b border-white/10">
              <div>
                <span className="text-xs text-slate-400 block">Standard Rate</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#F8FAFC]">
                  ${provider.hourlyRate}
                  <span className="text-sm font-normal text-slate-400">/hr</span>
                </span>
              </div>
              <span className="text-xs font-medium text-slate-400">
                Whop Checkout
              </span>
            </div>

            {errors.form && (
              <div
                role="alert"
                className="mb-4 p-3 text-xs text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-lg"
              >
                {errors.form}
              </div>
            )}

            {checkoutSession ? (
              <div className="space-y-5">
                <div className="p-4 bg-[#151C2C] border border-white/10 rounded-lg space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Whop Checkout Session</span>
                    <span className="font-mono text-slate-200">{checkoutSession.checkoutId}</span>
                  </div>
                  <div className="text-sm text-slate-300 space-y-1.5 pt-2 border-t border-white/10">
                    <div className="flex justify-between">
                      <span>{durationHours}h × ${provider.hourlyRate}/hr</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrencyCents(checkoutSession.subtotalCents)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Platform fee withheld from seller ({checkoutSession.feeRatePercent}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrencyCents(checkoutSession.platformFeeCents)}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#F8FAFC] pt-2 border-t border-white/10">
                      <span>Total due</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrencyCents(checkoutSession.amountCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {checkoutSession.checkoutUrl?.startsWith('https://') && (
                  <div className="p-3 bg-indigo-500/10 border border-indigo-400/20 rounded-lg space-y-2">
                    <p className="text-xs text-indigo-100">
                      Complete payment on Whop. You will be returned here and Getrich1 will verify the receipt directly with Whop before confirming the booking.
                    </p>
                    <a
                      href={checkoutSession.checkoutUrl}
                      target="_self"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-200 hover:text-indigo-100 underline underline-offset-2"
                    >
                      <span>Continue to secure Whop checkout</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  <p className="text-xs text-slate-400">
                    Do not close the checkout early. Your booking remains pending until Whop confirms the payment.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCheckoutSession(null)}
                    className="w-full px-4 py-2 text-xs font-medium text-slate-400 hover:text-[#F8FAFC] cursor-pointer"
                  >
                    Edit Booking Details
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleStartCheckout} noValidate className="space-y-4">
                {provider.serviceMode === 'both' && (
                  <div>
                    <span className="block text-xs font-medium text-slate-300 mb-1.5">
                      Service Format
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-200/70 rounded-lg">
                      {(['online', 'physical'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setDeliveryMode(mode)}
                          className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            activeDeliveryMode === mode
                              ? 'bg-[#151C2C] text-[#F8FAFC] shadow-sm'
                              : 'text-slate-400 hover:text-[#F8FAFC]'
                          }`}
                        >
                          {mode === 'online' ? 'Online' : 'In-Person'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="booking-date"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Date
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#151C2C] border border-white/15 rounded-lg text-[#F8FAFC] font-mono"
                    />
                    {errors.scheduledDate && (
                      <p className="text-xs text-rose-300 mt-1">{errors.scheduledDate}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-slot"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Time Slot
                    </label>
                    <select
                      id="booking-slot"
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#151C2C] border border-white/15 rounded-lg text-[#F8FAFC]"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="booking-duration"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Duration (hours)
                  </label>
                  <select
                    id="booking-duration"
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-[#151C2C] border border-white/15 rounded-lg text-[#F8FAFC] font-mono tabular-nums"
                  >
                    {[1, 2, 3, 4, 6, 8].map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? 'hour' : 'hours'}
                      </option>
                    ))}
                  </select>
                </div>

                {activeDeliveryMode === 'physical' && (
                  <div>
                    <label
                      htmlFor="booking-location"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      On-Site Address / Neighborhood
                    </label>
                    <input
                      id="booking-location"
                      type="text"
                      value={locationDetail}
                      onChange={(e) => setLocationDetail(e.target.value)}
                      placeholder="e.g., 412 Congress Ave, Austin, TX"
                      className="w-full px-3 py-2 text-xs bg-[#151C2C] border border-white/15 rounded-lg text-[#F8FAFC]"
                    />
                    {errors.locationDetail && (
                      <p className="text-xs text-rose-300 mt-1">{errors.locationDetail}</p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="booking-summary"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Task Scope &amp; Deliverables
                  </label>
                  <textarea
                    id="booking-summary"
                    rows={3}
                    value={taskSummary}
                    onChange={(e) => setTaskSummary(e.target.value)}
                    placeholder="Briefly describe what you need completed..."
                    className="w-full px-3 py-2 text-xs bg-[#151C2C] border border-white/15 rounded-lg text-[#F8FAFC]"
                  />
                  {errors.taskSummary && (
                    <p className="text-xs text-rose-300 mt-1">{errors.taskSummary}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>
                      Subtotal ({durationHours}h × ${provider.hourlyRate})
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrencyCents(pricing.subtotalCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>
                      Platform fee withheld from seller ({pricing.feeRatePercent}% · {provider.whopPlanTier} plan)
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrencyCents(pricing.platformFeeCents)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm text-[#F8FAFC] pt-1.5 border-t border-white/10">
                    <span>Buyer pays</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrencyCents(pricing.totalCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-300 pt-1">
                    <span>Seller receives after platform fee</span>
                    <span className="font-mono tabular-nums">{formatCurrencyCents(pricing.sellerNetCents)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full px-4 py-3 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-pink-600 rounded-lg hover:brightness-110 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Sending request...' : 'Send booking request'}
                </button>

                <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>No payment is taken until the work is approved</span>
                </p>
              </form>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

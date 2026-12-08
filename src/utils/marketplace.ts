import { calculateMarketplaceSplit } from '../../shared/marketplace-ledger.js';

export type ServiceMode = 'online' | 'physical' | 'both';

export type BookingDeliveryMode = 'online' | 'physical';

export type ServiceCategory =
  | 'Engineering & Web'
  | 'Design & Brand'
  | 'Home & Trades'
  | 'Coaching & Wellness'
  | 'Photography & Media'
  | 'Operations & Finance';

export type WhopPlanId = 'starter' | 'pro' | 'studio';

export type BookingStatus = 'pending' | 'confirmed' | 'delivered' | 'completed' | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'refunded';

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export interface ProviderProfile {
  id: string;
  ownerId: string;
  fullName: string;
  headline: string;
  bio: string;
  category: ServiceCategory;
  serviceMode: ServiceMode;
  location: string;
  locationLat?: number;
  locationLng?: number;
  hourlyRate: number;
  skills: string[];
  availability: string;
  avatarUrl?: string;
  whopPlanTier: WhopPlanId;
  completedBookings: number;
  rating: number;
  ratingCount?: number;
  isVerified?: boolean;
  averageResponseHours?: number;
  isActive: boolean;
  isSeed?: boolean;
}

export interface ServiceBooking {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail?: string;
  providerId: string;
  providerOwnerId: string;
  providerName: string;
  serviceMode: BookingDeliveryMode;
  scheduledDate: string;
  timeSlot: string;
  durationHours: number;
  taskSummary: string;
  locationDetail: string;
  subtotalCents: number;
  platformFeeCents: number;
  totalCents: number;
  whopCheckoutId: string;
  paymentStatus: PaymentStatus;
  status: BookingStatus;
  createdAtIso: string;
  deliverablesExpireAtIso?: string;
  payoutStatus?: 'not_ready' | 'pending' | 'processing' | 'paid' | 'failed';
  whopPaymentId?: string;
}

export interface WhopSubscription {
  userId: string;
  planId: WhopPlanId;
  whopMembershipId: string;
  whopCheckoutId?: string;
  status: SubscriptionStatus;
  monthlyPriceCents: number;
  currentPeriodEnd: string;
}

export interface SubscriptionPlanSpec {
  id: WhopPlanId;
  name: string;
  audience: string;
  monthlyPriceCents: number;
  bookingFeePercent: number;
  featuredPlacement: boolean;
  maxSkills: number;
  limitsSummary: string[];
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Engineering & Web',
  'Design & Brand',
  'Home & Trades',
  'Coaching & Wellness',
  'Photography & Media',
  'Operations & Finance',
];

export const SUBSCRIPTION_PLANS: Record<WhopPlanId, SubscriptionPlanSpec> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    audience: 'For solo specialists getting started',
    monthlyPriceCents: 0,
    bookingFeePercent: 8,
    featuredPlacement: false,
    maxSkills: 6,
    limitsSummary: [
      '8% Whop platform fee per booking',
      'Up to 6 verified skill tags',
      'Standard directory placement',
      'Whop checkout and server-side payment verification',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro Member',
    audience: 'For active pros booking weekly clients',
    monthlyPriceCents: 2900,
    bookingFeePercent: 2,
    featuredPlacement: true,
    maxSkills: 12,
    limitsSummary: [
      '2% reduced Whop booking fee',
      'Up to 12 searchable skill tags',
      'Priority placement in search results',
      'Whop Member Pass and payout onboarding',
    ],
  },
  studio: {
    id: 'studio',
    name: 'Studio Team',
    audience: 'For agencies & high-volume operators',
    monthlyPriceCents: 7900,
    bookingFeePercent: 0,
    featuredPlacement: true,
    maxSkills: 12,
    limitsSummary: [
      '0% platform booking fee on all tasks',
      'Top-tier featured directory badge',
      'Up to 12 skill tags & custom dispatch',
      'Whop payment and payout status updates',
    ],
  },
};

export interface BookingPricing {
  subtotalCents: number;
  platformFeeCents: number;
  totalCents: number;
  feeRatePercent: number;
  sellerNetCents: number;
}

export function calculateBookingPricing(
  hourlyRate: number,
  durationHours: number,
  planId: WhopPlanId = 'starter'
): BookingPricing {
  const safeRate = Math.max(15, Math.min(2500, Math.round(hourlyRate)));
  const safeHours = Math.max(1, Math.min(24, Math.round(durationHours)));
  const subtotalCents = safeRate * safeHours * 100;
  const plan = SUBSCRIPTION_PLANS[planId] ?? SUBSCRIPTION_PLANS.starter;
  const split = calculateMarketplaceSplit(subtotalCents, plan.bookingFeePercent);
  return {
    subtotalCents,
    platformFeeCents: split.platformFeeCents,
    // The buyer pays the agreed service subtotal. The platform fee is withheld
    // from the seller's share, not added as a buyer surcharge.
    totalCents: split.buyerChargeCents,
    feeRatePercent: plan.bookingFeePercent,
    sellerNetCents: split.sellerNetCents,
  };
}

export interface DirectoryFilters {
  query: string;
  location?: string;
  userLat?: number;
  userLng?: number;
  radiusKm?: number;
  minRating?: number;
  serviceMode: 'all' | 'online' | 'physical';
  category: 'All' | ServiceCategory;
  maxRate: number;
  sortBy: 'recommended' | 'rate_asc' | 'rate_desc' | 'rating';
}

export function filterAndSortProviders(
  providers: ProviderProfile[],
  filters: DirectoryFilters
): ProviderProfile[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = providers.filter((p) => {
    if (!p.isActive) return false;

    if (filters.serviceMode === 'online' && p.serviceMode === 'physical') {
      return false;
    }
    if (filters.serviceMode === 'physical' && p.serviceMode === 'online') {
      return false;
    }

    const locationQuery = (filters.location ?? '').trim().toLowerCase();
    if (filters.serviceMode === 'physical' && Number.isFinite(filters.userLat) && Number.isFinite(filters.userLng)) {
      if (!Number.isFinite(p.locationLat) || !Number.isFinite(p.locationLng)) return false;
      const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
      const dLat = toRadians((p.locationLat as number) - (filters.userLat as number));
      const dLng = toRadians((p.locationLng as number) - (filters.userLng as number));
      const lat1 = toRadians(filters.userLat as number);
      const lat2 = toRadians(p.locationLat as number);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
      const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      if (distanceKm > (filters.radiusKm ?? 30)) return false;
    } else if (filters.serviceMode !== 'online' && locationQuery && !p.location.toLowerCase().includes(locationQuery)) return false;
    if (p.rating < (filters.minRating ?? 0)) return false;

    if (filters.category !== 'All' && p.category !== filters.category) {
      return false;
    }

    if (p.hourlyRate > filters.maxRate) {
      return false;
    }

    if (q.length > 0) {
      const haystack = [
        p.fullName,
        p.headline,
        p.bio,
        p.category,
        p.location,
        ...p.skills,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filters.serviceMode === 'physical' && Number.isFinite(filters.userLat) && Number.isFinite(filters.userLng)) {
      const distance = (p: ProviderProfile) => {
        if (!Number.isFinite(p.locationLat) || !Number.isFinite(p.locationLng)) return Number.POSITIVE_INFINITY;
        const rad = (n: number) => (n * Math.PI) / 180;
        const dLat = rad((p.locationLat as number) - (filters.userLat as number));
        const dLng = rad((p.locationLng as number) - (filters.userLng as number));
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(filters.userLat as number)) * Math.cos(rad(p.locationLat as number)) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      return distance(a) - distance(b);
    }
    if (filters.sortBy === 'rate_asc') return a.hourlyRate - b.hourlyRate;
    if (filters.sortBy === 'rate_desc') return b.hourlyRate - a.hourlyRate;
    if (filters.sortBy === 'rating') return b.rating - a.rating || b.completedBookings - a.completedBookings;

    // 'recommended': studio/pro tier boost + rating + completed bookings
    const tierScore = (tier: WhopPlanId) => (tier === 'studio' ? 2 : tier === 'pro' ? 1 : 0);
    const tierDiff = tierScore(b.whopPlanTier) - tierScore(a.whopPlanTier);
    if (tierDiff !== 0) return tierDiff;
    return b.rating * 10 + b.completedBookings * 0.1 - (a.rating * 10 + a.completedBookings * 0.1);
  });
}

export interface ProviderInput {
  fullName: string;
  headline: string;
  bio: string;
  category: ServiceCategory;
  serviceMode: ServiceMode;
  location: string;
  hourlyRate: number;
  skills: string[];
  availability: string;
}

export function validateProviderProfileInput(
  input: ProviderInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const headline = input.headline.trim();
  const bio = input.bio.trim();
  const location = input.location.trim();
  const availability = input.availability.trim();
  const cleanSkills = input.skills.map((s) => s.trim()).filter(Boolean);

  if (fullName.length < 2 || fullName.length > 80) {
    errors.fullName = 'Enter your full name (2 to 80 characters).';
  }
  if (headline.length < 5 || headline.length > 140) {
    errors.headline = 'Enter a concise professional headline (5 to 140 characters).';
  }
  if (bio.length < 10 || bio.length > 1200) {
    errors.bio = 'Describe your experience and deliverables (10 to 1,200 characters).';
  }
  if (!SERVICE_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid service category.';
  }
  if (!['online', 'physical', 'both'].includes(input.serviceMode)) {
    errors.serviceMode = 'Select whether you work online, in-person, or both.';
  }
  if (location.length < 2 || location.length > 100) {
    errors.location = 'Specify your city or remote coverage area (2 to 100 characters).';
  }
  if (!Number.isFinite(input.hourlyRate) || input.hourlyRate < 15 || input.hourlyRate > 2500) {
    errors.hourlyRate = 'Hourly rate must be between $15 and $2,500.';
  }
  if (cleanSkills.length < 1 || cleanSkills.length > 12) {
    errors.skills = 'Add between 1 and 12 core skills.';
  }
  if (availability.length < 2 || availability.length > 120) {
    errors.availability = 'Provide your typical availability window (2 to 120 characters).';
  }
  return errors;
}

export interface BookingDraftInput {
  scheduledDate: string;
  timeSlot: string;
  durationHours: number;
  taskSummary: string;
  serviceMode: BookingDeliveryMode;
  locationDetail: string;
}

export function validateBookingInput(input: BookingDraftInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.scheduledDate || input.scheduledDate.length < 8) {
    errors.scheduledDate = 'Select a preferred service date.';
  }
  if (!input.timeSlot || input.timeSlot.length < 3) {
    errors.timeSlot = 'Select an available time slot.';
  }
  if (!Number.isFinite(input.durationHours) || input.durationHours < 1 || input.durationHours > 24) {
    errors.durationHours = 'Duration must be between 1 and 24 hours.';
  }
  const summary = input.taskSummary.trim();
  if (summary.length < 5 || summary.length > 600) {
    errors.taskSummary = 'Describe the task scope (5 to 600 characters).';
  }
  if (input.serviceMode === 'physical' && input.locationDetail.trim().length < 4) {
    errors.locationDetail = 'Enter a street address or meeting location for physical services.';
  }
  return errors;
}

export function formatCurrencyCents(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatServiceModeLabel(mode: ServiceMode): string {
  if (mode === 'online') return 'Online';
  if (mode === 'physical') return 'In-Person';
  return 'Online & In-Person';
}

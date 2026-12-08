import test from 'node:test';
import { calculateMarketplaceSplit, calculateSellerNetCents, resolveActiveSellerPlan, resolvePayoutSettlementStatus, validateWithdrawalRequest } from '../../shared/marketplace-ledger.js';
import assert from 'node:assert/strict';
import {
  calculateBookingPricing,
  filterAndSortProviders,
  validateBookingInput,
  validateProviderProfileInput,
  type ProviderProfile,
} from './marketplace';

const sampleProviders: ProviderProfile[] = [
  {
    id: 'p1',
    ownerId: 'u1',
    fullName: 'Elena Vance',
    headline: 'Full-Stack TypeScript & Cloud Architect',
    bio: 'Production web apps and APIs.',
    category: 'Engineering & Web',
    serviceMode: 'online',
    location: 'Remote Worldwide',
    hourlyRate: 145,
    skills: ['React', 'TypeScript', 'Node.js'],
    availability: 'Mon-Fri',
    whopPlanTier: 'pro',
    completedBookings: 42,
    rating: 4.9,
    isActive: true,
  },
  {
    id: 'p2',
    ownerId: 'u2',
    fullName: 'Marcus Chen',
    headline: 'Master Electrician & Smart Home Installer',
    bio: 'Licensed residential & studio wiring.',
    category: 'Home & Trades',
    serviceMode: 'physical',
    location: 'Austin, TX',
    hourlyRate: 95,
    skills: ['Electrical', 'EV Chargers', 'Lutron'],
    availability: 'Tue-Sat',
    whopPlanTier: 'studio',
    completedBookings: 68,
    rating: 5.0,
    isActive: true,
  },
  {
    id: 'p3',
    ownerId: 'u3',
    fullName: 'Inactive Draft',
    headline: 'Draft Profile',
    bio: 'Should never show up in directory.',
    category: 'Design & Brand',
    serviceMode: 'both',
    location: 'New York, NY',
    hourlyRate: 80,
    skills: ['Figma'],
    availability: 'Weekends',
    whopPlanTier: 'starter',
    completedBookings: 0,
    rating: 5.0,
    isActive: false,
  },
];

test('calculateBookingPricing applies tier fees accurately', () => {
  const starter = calculateBookingPricing(100, 2, 'starter');
  assert.equal(starter.subtotalCents, 20000);
  assert.equal(starter.platformFeeCents, 1600);
  assert.equal(starter.totalCents, 20000); // buyer pays subtotal; fee is withheld from seller
  assert.equal(starter.sellerNetCents, 18400);

  const pro = calculateBookingPricing(100, 2, 'pro');
  assert.equal(pro.platformFeeCents, 400);
  assert.equal(pro.totalCents, 20000);
  assert.equal(pro.sellerNetCents, 19600);

  const studio = calculateBookingPricing(100, 2, 'studio');
  assert.equal(studio.platformFeeCents, 0);
  assert.equal(studio.totalCents, 20000);
  assert.equal(studio.sellerNetCents, 20000);
});

test('filterAndSortProviders filters by mode, query, rate, and excludes inactive profiles', () => {
  const allActive = filterAndSortProviders(sampleProviders, {
    query: '',
    serviceMode: 'all',
    category: 'All',
    maxRate: 500,
    sortBy: 'recommended',
  });
  assert.equal(allActive.length, 2);
  assert.equal(allActive[0].id, 'p2'); // studio tier comes first

  const onlineOnly = filterAndSortProviders(sampleProviders, {
    query: 'react',
    serviceMode: 'online',
    category: 'All',
    maxRate: 500,
    sortBy: 'rate_asc',
  });
  assert.equal(onlineOnly.length, 1);
  assert.equal(onlineOnly[0].id, 'p1');

  const capped = filterAndSortProviders(sampleProviders, {
    query: '',
    serviceMode: 'all',
    category: 'All',
    maxRate: 100,
    sortBy: 'rate_asc',
  });
  assert.equal(capped.length, 1);
  assert.equal(capped[0].id, 'p2');
});

test('validateProviderProfileInput enforces required fields and bounds', () => {
  const invalid = validateProviderProfileInput({
    fullName: 'A',
    headline: 'Hi',
    bio: 'Too short',
    category: 'Engineering & Web',
    serviceMode: 'online',
    location: 'X',
    hourlyRate: 5,
    skills: [],
    availability: '',
  });
  assert.ok(invalid.fullName);
  assert.ok(invalid.headline);
  assert.ok(invalid.bio);
  assert.ok(invalid.location);
  assert.ok(invalid.hourlyRate);
  assert.ok(invalid.skills);
  assert.ok(invalid.availability);

  const valid = validateProviderProfileInput({
    fullName: 'Elena Vance',
    headline: 'Senior Full-Stack Engineer',
    bio: 'Helping product teams ship reliable TypeScript applications.',
    category: 'Engineering & Web',
    serviceMode: 'online',
    location: 'Remote Worldwide',
    hourlyRate: 120,
    skills: ['TypeScript', 'React'],
    availability: 'Mon-Fri 9am-5pm',
  });
  assert.deepEqual(valid, {});
});

test('validateBookingInput requires address for physical bookings', () => {
  const physicalMissingAddress = validateBookingInput({
    scheduledDate: '2026-12-10',
    timeSlot: '10:00 AM',
    durationHours: 2,
    taskSummary: 'Install wall-mounted Level 2 EV charger.',
    serviceMode: 'physical',
    locationDetail: '',
  });
  assert.ok(physicalMissingAddress.locationDetail);

  const onlineOk = validateBookingInput({
    scheduledDate: '2026-12-10',
    timeSlot: '10:00 AM',
    durationHours: 2,
    taskSummary: 'Architecture review and React performance audit.',
    serviceMode: 'online',
    locationDetail: '',
  });
  assert.deepEqual(onlineOk, {});
});

test('marketplace ledger reconciles buyer charge, platform fee, and seller net', () => {
  const split = calculateMarketplaceSplit(10_000, 8);
  assert.deepEqual(split, {
    buyerChargeCents: 10_000,
    platformFeeCents: 800,
    sellerNetCents: 9_200,
  });
  assert.equal(split.buyerChargeCents, split.platformFeeCents + split.sellerNetCents);
});

test('seller net calculation rejects invalid or over-deducted amounts', () => {
  assert.equal(calculateSellerNetCents(10_000, 800), 9_200);
  assert.throws(() => calculateSellerNetCents(10_000, 10_001));
  assert.throws(() => calculateSellerNetCents(-1, 0));
});

test('payout status remains processing until Whop confirms settlement', () => {
  assert.equal(resolvePayoutSettlementStatus('transfer.created', 'processing'), 'processing');
  assert.equal(resolvePayoutSettlementStatus('transfer.completed', 'processing'), 'processing');
  assert.equal(resolvePayoutSettlementStatus('transfer.completed', 'succeeded'), 'paid');
  assert.equal(resolvePayoutSettlementStatus('transfer.failed', 'failed'), 'failed');
});

test('simulated withdrawal validation accepts available amounts and rejects invalid requests', () => {
  assert.deepEqual(validateWithdrawalRequest(9_200, 5_000), { valid: true });
  assert.equal(validateWithdrawalRequest(9_200, 0).valid, false);
  assert.equal(validateWithdrawalRequest(9_200, 9_201).valid, false);
  assert.equal(validateWithdrawalRequest(-1, 100).valid, false);
});


test('resolveActiveSellerPlan uses only a current active subscription and falls back to Starter', () => {
  const now = Date.parse('2026-12-06T00:00:00.000Z');
  assert.equal(resolveActiveSellerPlan({ planId: 'pro', status: 'active', currentPeriodEnd: '2027-01-06T00:00:00.000Z' }, now), 'pro');
  assert.equal(resolveActiveSellerPlan({ planId: 'studio', status: 'active', currentPeriodEnd: '2027-01-06T00:00:00.000Z' }, now), 'studio');
  assert.equal(resolveActiveSellerPlan({ planId: 'studio', status: 'cancelled', currentPeriodEnd: '2027-01-06T00:00:00.000Z' }, now), 'starter');
  assert.equal(resolveActiveSellerPlan({ planId: 'pro', status: 'active', currentPeriodEnd: '2026-12-05T00:00:00.000Z' }, now), 'starter');
  assert.equal(resolveActiveSellerPlan({ planId: 'gold', status: 'active', currentPeriodEnd: '2027-01-06T00:00:00.000Z' }, now), 'starter');
});

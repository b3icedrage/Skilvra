import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCreatorMarketplaceSplit } from './creator-marketplace.js';

test('creator marketplace split allocates all cents exactly', () => {
  const split = calculateCreatorMarketplaceSplit(2000, 15, 15);
  assert.deepEqual(split, { grossCents: 2000, platformFeeCents: 300, promoterCommissionCents: 300, creatorEarningsCents: 1400, platformRatePercent: 15, promoterRatePercent: 15 });
  assert.equal(split.platformFeeCents + split.promoterCommissionCents + split.creatorEarningsCents, 2000);
});
test('without a promoter, creator receives all after platform commission', () => {
  const split = calculateCreatorMarketplaceSplit(1000, 0, 15);
  assert.equal(split.creatorEarningsCents, 850);
  assert.equal(split.promoterCommissionCents, 0);
});
test('rejects invalid prices and commission rates', () => {
  assert.throws(() => calculateCreatorMarketplaceSplit(99));
  assert.throws(() => calculateCreatorMarketplaceSplit(1000, 51));
  assert.throws(() => calculateCreatorMarketplaceSplit(1000, 60, 25));
});

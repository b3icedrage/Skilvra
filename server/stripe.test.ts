import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { calculateStripeSplit, verifyStripeWebhookSignature } from './stripe.js';

test('Stripe split allocates 15% to SKILVRA and 85% to creator exactly', () => {
  assert.deepEqual(calculateStripeSplit(10000), { grossCents: 10000, platformFeeCents: 1500, creatorTransferCents: 8500 });
  assert.deepEqual(calculateStripeSplit(999), { grossCents: 999, platformFeeCents: 150, creatorTransferCents: 849 });
});
test('Stripe split rejects invalid or unsafe amounts', () => {
  assert.throws(() => calculateStripeSplit(0));
  assert.throws(() => calculateStripeSplit(99));
  assert.throws(() => calculateStripeSplit(Number.MAX_SAFE_INTEGER + 1));
});
test('Stripe webhook signature accepts valid signatures and rejects tampering/replay', () => {
  const secret='whsec_test_secret', body='{"type":"payment_intent.succeeded"}', now=1900000000;
  const sig=crypto.createHmac('sha256',secret).update(`${now}.${body}`).digest('hex');
  assert.equal(verifyStripeWebhookSignature(body,`t=${now},v1=${sig}`,secret,now),true);
  assert.equal(verifyStripeWebhookSignature(body.replace('succeeded','failed'),`t=${now},v1=${sig}`,secret,now),false);
  assert.equal(verifyStripeWebhookSignature(body,`t=${now-600},v1=${sig}`,secret,now),false);
});

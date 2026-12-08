import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync(new URL('./DRAFT_firestore.rules', import.meta.url), 'utf8');
const productionRulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('rules enforce global safety net and rules_version 2', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('rules isolate user PII and forbid blanket user list queries', () => {
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rulesText, /data\.role is string && data\.role == 'member'/);
});

test('rules enforce validation helpers and path ID hardening', () => {
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isValidProvider\(data\)/);
  assert.match(rulesText, /function isValidBooking\(data\)/);
  assert.match(rulesText, /function isValidSubscription\(data\)/);
  assert.match(rulesText, /allow update: if isValidId\(providerId\)\s*&& isVerifiedUser\(\)\s*&& isValidProvider\(incoming\(\)\)/);
  assert.match(rulesText, /allow update: if isValidId\(bookingId\)\s*&& isVerifiedUser\(\)\s*&& isValidBooking\(incoming\(\)\)/);
});

test('rules enforce terminal state locking and parent provider existence on bookings', () => {
  assert.match(rulesText, /existing\(\)\.status in \['pending', 'confirmed'\]/);
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/providers\/\$\(incoming\(\)\.providerId\)\)/);
});


test('production rules prevent buyer self-promotion and require seller role for provider profiles', () => {
  assert.match(productionRulesText, /function isSeller\(\)/);
  assert.match(productionRulesText, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(productionRulesText, /allow create: if isValidId\(providerId\)[\s\S]*?&& isSeller\(\)/);
  assert.match(productionRulesText, /allow update: if isValidId\\(providerId\\)[\\s\\S]*?isAdmin\\(\\) \\|\\|[\\s\\S]*?isSeller\\(\\)[\\s\\S]*?existing\\(\\)\\.ownerId == request\\.auth\\.uid/);
});

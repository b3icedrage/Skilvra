import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, normalizeTarget } from './monitoring.js';

test('monitoring accepts ordinary public IPv4 and IPv6 addresses', () => {
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('1.1.1.1'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});

test('monitoring blocks private, loopback, link-local and documentation addresses', () => {
  for (const address of ['10.0.0.1', '127.0.0.1', '192.168.1.2', '169.254.1.1', '172.16.0.1', '100.64.0.1', '192.0.2.1', '198.51.100.1', '203.0.113.1', '::1', 'fc00::1', 'fe80::1', '2001:db8::1', 'ff02::1', '2001:10::1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test('website URL normalization adds HTTPS and rejects unsafe protocols, credentials and ports', () => {
  assert.equal(normalizeTarget('example.com').href, 'https://example.com/');
  assert.equal(normalizeTarget('https://example.com/path').hostname, 'example.com');
  assert.throws(() => normalizeTarget('file:///etc/passwd'));
  assert.throws(() => normalizeTarget('javascript:alert(1)'));
  assert.throws(() => normalizeTarget('ftp://example.com'));
  assert.throws(() => normalizeTarget('https://user:pass@example.com'));
  assert.throws(() => normalizeTarget('https://example.com:8080'));
  assert.throws(() => normalizeTarget('not a url'));
});

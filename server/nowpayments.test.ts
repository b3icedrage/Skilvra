import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyNowPaymentsSignature } from './nowpayments.js';
test('NOWPayments IPN signature validates recursively sorted payloads',()=>{
 const secret='test_ipn_secret';process.env.NOWPAYMENTS_IPN_SECRET=secret;
 const payload={z:1,nested:{b:2,a:1},a:'value'};
 const sorted=JSON.stringify({a:'value',nested:{a:1,b:2},z:1});
 const signature=crypto.createHmac('sha512',secret).update(sorted).digest('hex');
 assert.equal(verifyNowPaymentsSignature(payload,signature),true);
 assert.equal(verifyNowPaymentsSignature(payload,'0'.repeat(128)),false);
});

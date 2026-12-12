import { chromium } from 'playwright-core';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const baseUrl = (process.env.SKILVRA_URL || 'https://skilvra.vercel.app').replace(/\/$/, '');
const operatorKey = process.env.SKILVRA_OPERATOR_KEY;
const cdpEndpoint = process.env.BROWSER_CDP_ENDPOINT;
const dashboardUrl = process.env.NOWPAYMENTS_DASHBOARD_URL || 'https://account.nowpayments.io/balances-and-payouts';

if (!operatorKey || !cdpEndpoint) {
  console.error('Set SKILVRA_OPERATOR_KEY and BROWSER_CDP_ENDPOINT. Do not put account passwords or wallet keys here.');
  process.exit(1);
}

const rl = readline.createInterface({ input, output });
const browser = await chromium.connectOverCDP(cdpEndpoint);
const context = browser.contexts()[0];
if (!context) throw new Error('The remote browser has no active context. Sign in to NOWPayments in that browser first.');

let page = context.pages()[0] || await context.newPage();
await page.goto(dashboardUrl, { waitUntil: 'domcontentloaded' });
console.log('NOWPayments opened. Complete login/2FA in the browser if prompted.');
console.log('This worker never stores credentials and never clicks a final payout/withdraw button.');

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}/api/${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      'x-skilvra-operator-key': operatorKey,
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `SKILVRA request failed (${response.status})`);
  return body;
}

try {
  while (true) {
    const { items = [] } = await request('nowpayments/operator');
    if (!items.length) {
      console.log('No payouts are currently ready.');
      const answer = await rl.question('Check again? [y/N] ');
      if (answer.trim().toLowerCase() !== 'y') break;
      continue;
    }

    console.log(`\n${items.length} payout(s) ready for review.`);
    for (const item of items) {
      console.log('\n----------------------------------------');
      console.log(`Booking: ${item.bookingId}`);
      console.log(`Amount: ${item.amount ?? 'CHECK LEDGER'} ${item.currency ?? ''}`);
      console.log(`Network: ${item.network ?? 'CHECK CREATOR WALLET'}`);
      console.log(`Destination: ${item.walletAddress ?? 'MISSING'}`);
      console.log('Verify every field against the NOWPayments dashboard before proceeding.');
      const open = await rl.question('Open/refresh the payout dashboard for this item? [Y/n] ');
      if (open.trim().toLowerCase() !== 'n') {
        await page.goto(dashboardUrl, { waitUntil: 'domcontentloaded' });
        await page.bringToFront();
      }
      console.log('Complete the payout in NOWPayments yourself, including any 2FA and final confirmation.');
      const reference = (await rl.question('Paste the confirmed payout ID / blockchain transaction reference (blank skips): ')).trim();
      if (!reference) continue;
      const confirm = (await rl.question('Have you personally verified the payout is FINISHED/sent? Type YES: ')).trim();
      if (confirm !== 'YES') {
        console.log('Not recorded. No status change made.');
        continue;
      }
      const result = await request('nowpayments/operator', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: item.bookingId,
          transactionReference: reference,
          humanConfirmed: true,
        }),
      });
      console.log(result.recorded ? `Recorded settlement for ${item.bookingId}.` : 'Settlement was not recorded.');
    }
    const answer = await rl.question('\nRefresh queue? [Y/n] ');
    if (answer.trim().toLowerCase() === 'n') break;
  }
} finally {
  rl.close();
  await browser.close().catch(() => {});
}

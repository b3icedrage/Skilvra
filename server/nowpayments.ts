import crypto from 'node:crypto';
const API_BASE = process.env.NOWPAYMENTS_MODE === 'live' ? 'https://api.nowpayments.io/v1' : 'https://api-sandbox.nowpayments.io/v1';
export class PayoutSubmissionUncertainError extends Error { constructor(message:string){super(message);this.name='PayoutSubmissionUncertainError';} }
export function isNowPaymentsConfigured() { return Boolean(process.env.NOWPAYMENTS_API_KEY?.trim() && process.env.NOWPAYMENTS_IPN_SECRET?.trim()); }
function apiKey() { const value = process.env.NOWPAYMENTS_API_KEY?.trim(); if (!value) throw new Error('NOWPAYMENTS_API_KEY is not configured.'); return value; }
async function npRequest(path: string, init: RequestInit = {}) {
 const response = await fetch(`${API_BASE}${path}`, { ...init, signal: init.signal ?? AbortSignal.timeout(12000), headers: { 'x-api-key': apiKey(), ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) } });
 const body = await response.json().catch(() => ({})) as Record<string, any>;
 if (!response.ok) throw new Error(String(body.message ?? body.error ?? body.description ?? `NOWPayments API returned HTTP ${response.status}`).slice(0,240));
 return body;
}
function tickerOf(v:any):string { if(typeof v==='string') return v.trim().toLowerCase(); if(v&&typeof v==='object') { const explicit=String(v.code??v.ticker??v.id??'').trim().toLowerCase(); if(explicit) return explicit; const currency=String(v.currency??'').trim().toLowerCase(); const network=String(v.network??v.network_name??v.chain??'').trim().toLowerCase(); if(!currency) return ''; if(/\s/.test(currency)) return currency; if(network.replace(/[\s_-]+/g,'')==='omni'&&currency==='usdt') return 'usdt omni'; return currency; } return ''; }
function currencyInfo(currency:string, raw?:any) {
 const ticker=currency.toLowerCase();
 const label=String(raw?.name??raw?.label??ticker.toUpperCase());
 const explicitNetwork=String(raw?.network??raw?.network_name??raw?.chain??'').trim();
 const network=explicitNetwork || (ticker.includes('omni')?'OMNI':ticker.includes('trc20')?'TRON':ticker.includes('bsc')?'BNB Smart Chain':ticker.includes('matic')||ticker.includes('polygon')?'Polygon':ticker.includes('sol')?'Solana':ticker.includes('erc20')?'Ethereum':ticker.includes('btc')?'Bitcoin':ticker.includes('eth')?'Ethereum':ticker.includes('ltc')?'Litecoin':ticker.includes('doge')?'Dogecoin':ticker.includes('xrp')?'XRP Ledger':ticker.includes('ada')?'Cardano':ticker.includes('dot')?'Polkadot':ticker.includes('avax')?'Avalanche':ticker.includes('cusd')?'Celo':'Network specified by NOWPayments');
 return {label,network};
}
export async function getSupportedCurrencies() {
 const data=await npRequest('/merchant/coins');
 const raw=Array.isArray(data)?data:Array.isArray(data.currencies)?data.currencies:Array.isArray(data.selectedCurrencies)?data.selectedCurrencies:Array.isArray(data.coins)?data.coins:[];
 const unique=new Map<string,any>();
 for(const item of raw){const ticker=tickerOf(item);if(ticker&&!unique.has(ticker))unique.set(ticker,item);}
 return [...unique.entries()].map(([currency,item])=>({currency,...currencyInfo(currency,item)})).sort((a,b)=>a.label.localeCompare(b.label)||a.currency.localeCompare(b.currency));
}
export async function getSupportedStablecoins() { return (await getSupportedCurrencies()).filter(x=>x.currency.includes('usdc')||x.currency.includes('usdt')||x.currency.includes('cusd')); }
export async function assertSupportedStablecoin(currency:string) {
 const normalized=currency.trim().toLowerCase(); if(!normalized) throw new Error('Choose a stablecoin and network.');
 const available=await getSupportedCurrencies(); if(!available.some(x=>x.currency===normalized)) throw new Error('That currency/network is not enabled for your NOWPayments merchant account.');
 return normalized;
}
async function assertPaymentEstimate(priceAmount:number,payCurrency:string) {
 if(!Number.isFinite(priceAmount)||priceAmount<=0) throw new Error('Invalid booking payment amount.');
 // Estimate direction is fiat USD -> selected crypto network, never crypto -> USD.
 const amount=(priceAmount/100).toFixed(2);
 const estimate=await npRequest(`/estimate?amount=${encodeURIComponent(amount)}&currency_from=usd&currency_to=${encodeURIComponent(payCurrency)}`);
 const estimated=Number(estimate.estimated_amount??estimate.amount);
 if(!Number.isFinite(estimated)||estimated<=0) throw new Error(`NOWPayments could not estimate USD to ${payCurrency.toUpperCase()}. Ask the seller to select another enabled USDT/USDC network.`);
 return estimated;
}
export async function createInvoice(input:{priceAmount:number;orderId:string;description:string;payCurrency:string;callbackUrl:string;successUrl:string;cancelUrl:string}) {
 const payCurrency=await assertSupportedStablecoin(input.payCurrency);
 await assertPaymentEstimate(input.priceAmount,payCurrency);
 return npRequest('/invoice',{method:'POST',body:JSON.stringify({price_amount:(input.priceAmount/100).toFixed(2),price_currency:'usd',pay_currency:payCurrency,order_id:input.orderId,order_description:input.description.slice(0,120),ipn_callback_url:input.callbackUrl,success_url:input.successUrl,cancel_url:input.cancelUrl,is_fixed_rate:false,is_fee_paid_by_user:false})});
}
function sortObject(value:any):any { if(Array.isArray(value)) return value.map(sortObject); if(!value||typeof value!=='object') return value; return Object.keys(value).sort().reduce((out:Record<string,any>,key)=>{out[key]=sortObject(value[key]);return out;},{}); }
export function verifyNowPaymentsSignature(payload:unknown,signature:string) {
 const secret=process.env.NOWPAYMENTS_IPN_SECRET?.trim(); if(!secret||!signature) return false;
 const expected=crypto.createHmac('sha512',secret).update(JSON.stringify(sortObject(payload))).digest();
 const supplied=Buffer.from(signature.trim(),'hex'); return supplied.length===expected.length&&crypto.timingSafeEqual(supplied,expected);
}
export async function getPayment(paymentId:string) { if(!/^[A-Za-z0-9_-]{1,100}$/.test(paymentId)) throw new Error('Invalid NOWPayments payment ID.'); return npRequest(`/payment/${encodeURIComponent(paymentId)}`); }
async function payoutAuthToken() {
 const email=process.env.NOWPAYMENTS_EMAIL?.trim(),password=process.env.NOWPAYMENTS_PASSWORD;
 if(!email||!password) throw new Error('NOWPAYMENTS_EMAIL and NOWPAYMENTS_PASSWORD are required for seller payouts.');
 const response=await fetch(`${API_BASE}/auth`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
 const body=await response.json().catch(()=>({})) as {token?:string;message?:string};
 if(!response.ok||!body.token) throw new Error(body.message||'NOWPayments payout authentication failed.');
 return body.token;
}
export async function validatePayoutAddress(address:string,currency:string) {
 const ticker=await assertSupportedStablecoin(currency);
 const result=await npRequest('/payout/validate-address',{method:'POST',body:JSON.stringify({address:address.trim(),currency:ticker})});
 if(result.valid===false||result.result===false) throw new Error('NOWPayments rejected this wallet address for the selected network.');
 return ticker;
}
export async function createSellerPayout(input:{address:string;currency:string;fiatAmountCents:number;bookingId:string;callbackUrl:string}) {
 if(process.env.NOWPAYMENTS_PAYOUTS_ENABLED!=='true') throw new Error('NOWPayments payouts are disabled until account setup and test payouts are complete.');
 const currency=await assertSupportedStablecoin(input.currency);
 const estimate=await npRequest(`/estimate?amount=${(input.fiatAmountCents/100).toFixed(2)}&currency_from=usd&currency_to=${encodeURIComponent(currency)}`);
 const amount=Number(estimate.estimated_amount??estimate.amount); if(!Number.isFinite(amount)||amount<=0) throw new Error('NOWPayments could not estimate the seller payout amount.');
 const token=await payoutAuthToken();
 let response: Response;
 try {
  response=await fetch(`${API_BASE}/payout`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'x-api-key':apiKey(),'Content-Type':'application/json'},body:JSON.stringify({ipn_callback_url:input.callbackUrl,withdrawals:[{address:input.address,currency,amount,ipn_callback_url:input.callbackUrl}]})});
 } catch { throw new PayoutSubmissionUncertainError('The payout request connection failed after submission began. Reconcile NOWPayments before retrying.'); }
 let raw:string;
 try { raw=await response.text(); } catch { throw new PayoutSubmissionUncertainError('NOWPayments payout response body could not be read. Reconcile the dashboard before retrying.'); }
 let body:Record<string,any>;
 try { body=raw?JSON.parse(raw) as Record<string,any>:{}; }
 catch { throw new PayoutSubmissionUncertainError('NOWPayments returned an unreadable payout response. Reconcile the dashboard before retrying.'); }
 if(!response.ok) throw new Error(String(body.message??body.error??`NOWPayments payout returned HTTP ${response.status}`));
 return {id:String(body.id??body.withdrawal_id??''),batchId:String(body.batch_withdrawal_id??body.id??''),status:String(body.status??'PROCESSING').toUpperCase(),amount,currency};
}
import crypto from 'node:crypto';
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../firebase-admin.js';
import { createInvoice, getSupportedStablecoins, isNowPaymentsConfigured } from '../nowpayments.js';
import { calculateCreatorMarketplaceSplit } from '../../shared/creator-marketplace.js';

const products = () => adminDb().collection('creatorProducts');
const referrals = () => adminDb().collection('creatorReferrals');
const orders = () => adminDb().collection('creatorOrders');
const cleanText = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';

function publicAppUrl(): string {
  const configured = process.env.VERCEL_ENV === 'production'
    ? (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.APP_URL)
    : (process.env.VERCEL_URL || process.env.APP_URL);
  const value = String(configured || 'https://skilvra.vercel.app').trim();
  const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
  if (url.protocol !== 'https:') throw new Error('SKILVRA callback URLs must use HTTPS.');
  return url.origin;
}

const publicProduct = (id: string, data: DocumentData) => ({
  id, title: data.title, description: data.description, category: data.category,
  priceCents: data.priceCents, currency: 'USD', creatorName: data.creatorName,
  creatorId: data.creatorId, promoterRatePercent: data.promoterRatePercent ?? 15,
  createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
  salesCount: Number(data.salesCount ?? 0),
});

export default async function handler(req: any, res: any) {
  try {
    if (req.method === 'GET') {
      const action = String(req.query?.action ?? '');
      if (action === 'currencies') {
        if (!isNowPaymentsConfigured()) return res.status(503).json({ error: 'NOWPayments is not configured.' });
        return res.status(200).json({ currencies: await getSupportedStablecoins() });
      }
      if (action === 'product') {
        const id = String(req.query?.id ?? '');
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return res.status(400).json({ error: 'Invalid product ID.' });
        const snap = await products().doc(id).get();
        if (!snap.exists || snap.data()?.status !== 'active') return res.status(404).json({ error: 'Product not found.' });
        return res.status(200).json({ product: publicProduct(snap.id, snap.data()!) });
      }
      if (action === 'order') {
        const user = await verifyFirebaseRequest(req);
        const id = String(req.query?.id ?? '');
        if (!/^skp_[A-Za-z0-9_-]{8,80}$/.test(id)) return res.status(400).json({ error: 'Invalid order ID.' });
        const snap = await orders().doc(id).get();
        if (!snap.exists || snap.data()?.buyerId !== user.uid) return res.status(404).json({ error: 'Order not found.' });
        const order = snap.data()!;
        if (order.paymentStatus !== 'paid') return res.status(409).json({ error: 'Payment has not been confirmed yet.' });
        return res.status(200).json({ order: { id, paymentStatus: order.paymentStatus, productTitle: order.productTitle, deliveryInstructions: order.deliveryInstructions, creatorEarningsCents: order.creatorEarningsCents, promoterCommissionCents: order.promoterCommissionCents, disputeStatus: order.disputeStatus ?? null } });
      }
      if (action === 'mine') {
        const user = await verifyFirebaseRequest(req);
        const [ownProducts, creatorOrders, promoterOrders, ownReferrals] = await Promise.all([
          products().where('creatorId', '==', user.uid).limit(50).get(),
          orders().where('creatorId', '==', user.uid).limit(100).get(),
          orders().where('promoterId', '==', user.uid).limit(100).get(),
          referrals().where('promoterId', '==', user.uid).limit(100).get(),
        ]);
        return res.status(200).json({
          products: ownProducts.docs.map(d => ({ ...publicProduct(d.id, d.data()), status: d.data().status })),
          creatorOrders: creatorOrders.docs.map(d => ({ id: d.id, ...d.data() })),
          promoterOrders: promoterOrders.docs.map(d => { const x=d.data(); return { id:d.id, productTitle:x.productTitle, grossCents:x.grossCents, promoterCommissionCents:x.promoterCommissionCents, paymentStatus:x.paymentStatus, earningStatus:x.earningStatus, paidAt:x.paidAt ?? null }; }),
          referrals: ownReferrals.docs.map(d => ({ code: d.id, productId: d.data().productId, productTitle: d.data().productTitle, clicks: d.data().clicks ?? 0 })),
        });
      }
      const snapshot = await products().where('status', '==', 'active').limit(60).get();
      return res.status(200).json({ products: snapshot.docs.map(d => publicProduct(d.id, d.data())) });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const action = cleanText(req.body?.action, 40);

    if (action === 'track-click') {
      const code = cleanText(req.body?.code, 40);
      if (!/^[A-Za-z0-9_-]{10,40}$/.test(code)) return res.status(400).json({ error: 'Invalid referral link.' });
      const ref = referrals().doc(code);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.status !== 'active') return res.status(404).json({ error: 'Referral link not found.' });
      await ref.update({ clicks: FieldValue.increment(1), lastClickedAt: FieldValue.serverTimestamp() });
      return res.status(200).json({ tracked: true, productId: snap.data()?.productId });
    }

    const user = await verifyFirebaseRequest(req);

    if (action === 'report-order') {
      const orderId = cleanText(req.body?.orderId, 100);
      const reason = cleanText(req.body?.reason, 1000);
      if (!/^skp_[A-Za-z0-9_-]{8,80}$/.test(orderId) || reason.length < 15) return res.status(400).json({ error: 'Choose the order and explain the issue in at least 15 characters.' });
      const orderRef = orders().doc(orderId), snap = await orderRef.get();
      if (!snap.exists || snap.data()?.buyerId !== user.uid) return res.status(404).json({ error: 'Order not found.' });
      if (snap.data()?.paymentStatus !== 'paid') return res.status(409).json({ error: 'Only paid orders can be reported.' });
      if (snap.data()?.disputeStatus === 'open') return res.status(409).json({ error: 'A report is already open for this order.' });
      await orderRef.update({ disputeStatus: 'open', earningStatus: 'on_hold', reportReason: reason, reportedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      return res.status(200).json({ reported: true, earningStatus: 'on_hold' });
    }

    if (action === 'create-product') {
      const title = cleanText(req.body?.title, 90);
      const description = cleanText(req.body?.description, 1200);
      const category = cleanText(req.body?.category, 40);
      const deliveryInstructions = cleanText(req.body?.deliveryInstructions, 2000);
      const priceCents = Number(req.body?.priceCents);
      const promoterRatePercent = Number(req.body?.promoterRatePercent ?? 15);
      const categories = ['Templates', 'E-books', 'Courses', 'Design', 'Software', 'AI tools', 'Other'];
      if (req.body?.rightsConfirmed !== true) return res.status(400).json({ error: 'Confirm that you own or have permission to distribute this product.' });
      if (title.length < 3 || description.length < 20 || !categories.includes(category)) return res.status(400).json({ error: 'Add a clear title, at least 20 characters of description, and a valid category.' });
      if (!Number.isSafeInteger(priceCents) || priceCents < 100 || priceCents > 5_000_000) return res.status(400).json({ error: 'Price must be between $1 and $50,000 USD.' });
      try { calculateCreatorMarketplaceSplit(priceCents, promoterRatePercent, 15); } catch (e) { return res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid commission.' }); }
      if (deliveryInstructions.length < 5) return res.status(400).json({ error: 'Add buyer delivery instructions or a download link. Buyers only see this after confirmed payment.' });
      const creatorName = cleanText(user.name || user.email?.split('@')[0] || 'Creator', 70);
      const ref = await products().add({
        title, description, category, priceCents, currency: 'USD', creatorId: user.uid,
        creatorName, promoterRatePercent, deliveryInstructions, status: 'active',
        salesCount: 0, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        creatorEmail: user.email ?? null,
      });
      return res.status(201).json({ product: publicProduct(ref.id, (await ref.get()).data()!), message: 'Product published. Delivery instructions are only returned after payment confirmation.' });
    }

    if (action === 'create-referral') {
      const productId = cleanText(req.body?.productId, 128);
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(productId)) return res.status(400).json({ error: 'Invalid product ID.' });
      const productSnap = await products().doc(productId).get();
      if (!productSnap.exists || productSnap.data()?.status !== 'active') return res.status(404).json({ error: 'Active product not found.' });
      const product = productSnap.data()!;
      if (product.creatorId === user.uid) return res.status(400).json({ error: 'Creators cannot earn referral commission on their own products.' });
      const commissionRatePercent = Number(product.promoterRatePercent ?? 15);
      if (commissionRatePercent <= 0) return res.status(409).json({ error: 'This creator has not enabled promoter commissions for this product.' });
      const code = crypto.randomBytes(9).toString('base64url');
      await referrals().doc(code).create({
        code, productId, productTitle: product.title, creatorId: product.creatorId,
        promoterId: user.uid, promoterName: cleanText(user.name || user.email?.split('@')[0] || 'Promoter', 70),
        commissionRatePercent,
        clicks: 0, status: 'active', createdAt: FieldValue.serverTimestamp(),
      });
      const origin = publicAppUrl();
      return res.status(201).json({ code, url: origin + '/?product=' + encodeURIComponent(productId) + '&ref=' + encodeURIComponent(code) });
    }

    if (action === 'checkout') {
      if (!isNowPaymentsConfigured()) return res.status(503).json({ error: 'NOWPayments checkout is not configured.' });
      const productId = cleanText(req.body?.productId, 128);
      const referralCode = cleanText(req.body?.referralCode, 40);
      const payCurrency = cleanText(req.body?.payCurrency, 40).toLowerCase();
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(productId) || !payCurrency) return res.status(400).json({ error: 'Choose a product and payment currency.' });
      const productSnap = await products().doc(productId).get();
      if (!productSnap.exists || productSnap.data()?.status !== 'active') return res.status(404).json({ error: 'Product is unavailable.' });
      const product = productSnap.data()!;
      if (product.creatorId === user.uid) return res.status(400).json({ error: 'You cannot purchase your own product.' });
      let promoterId: string | null = null, promoterRatePercent = 0;
      if (referralCode) {
        const refSnap = await referrals().doc(referralCode).get();
        if (refSnap.exists) {
          const ref = refSnap.data()!;
          if (ref.status === 'active' && ref.productId === productId && ref.promoterId !== user.uid && ref.promoterId !== product.creatorId) {
            promoterId = String(ref.promoterId);
            promoterRatePercent = Number(ref.commissionRatePercent ?? 0);
          }
        }
      }
      const split = calculateCreatorMarketplaceSplit(Number(product.priceCents), promoterRatePercent, 15);
      const orderId = 'skp_' + crypto.randomBytes(12).toString('hex');
      const appUrl = publicAppUrl();
      const orderRef = orders().doc(orderId);
      await orderRef.create({
        productId, productTitle: product.title, buyerId: user.uid, creatorId: product.creatorId,
        promoterId, promoterRatePercent, promoterCommissionCents: split.promoterCommissionCents,
        creatorEarningsCents: split.creatorEarningsCents, platformFeeCents: split.platformFeeCents,
        grossCents: split.grossCents, currency: 'USD', paymentStatus: 'pending',
        paymentProvider: 'nowpayments', invoiceCreationStatus: 'creating',
        payCurrency, referralCode: promoterId ? referralCode : null,
        deliveryInstructions: product.deliveryInstructions, createdAt: FieldValue.serverTimestamp(),
      });
      try {
        const invoice = await createInvoice({
          priceAmount: split.grossCents, orderId, description: 'SKILVRA: ' + String(product.title).slice(0, 100),
          payCurrency, callbackUrl: appUrl + '/api/nowpayments/webhook',
          successUrl: appUrl + '/?payment=success&order_id=' + encodeURIComponent(orderId),
          cancelUrl: appUrl + '/?payment=cancelled&order_id=' + encodeURIComponent(orderId),
        });
        const invoiceId = String(invoice.id ?? ''), invoiceUrl = String(invoice.invoice_url ?? '');
        if (!invoiceId || !/^https:\/\//i.test(invoiceUrl)) throw new Error('NOWPayments did not return a valid hosted invoice URL.');
        await orderRef.update({ nowPaymentsInvoiceId: invoiceId, nowPaymentsInvoiceUrl: invoiceUrl, invoiceCreationStatus: 'ready', updatedAt: FieldValue.serverTimestamp() });
        return res.status(201).json({ checkoutUrl: invoiceUrl, orderId, split });
      } catch (error) {
        await orderRef.update({ invoiceCreationStatus: 'failed', invoiceFailureMessage: error instanceof Error ? error.message.slice(0, 180) : 'Invoice creation failed.', updatedAt: FieldValue.serverTimestamp() });
        throw error;
      }
    }

    return res.status(400).json({ error: 'Unknown marketplace action.' });
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({ error: error.message });
    console.error('SKILVRA creator marketplace request failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Marketplace request failed.' });
  }
}

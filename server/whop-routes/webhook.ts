import { adminDb, adminDefaultDb } from '../../server/firebase-admin.js';
import type { DocumentReference, DocumentSnapshot } from 'firebase-admin/firestore';
import { verifyWhopWebhookSignature } from '../../server/whop.js';
import { resolvePayoutSettlementStatus } from '../../shared/marketplace-ledger.js';

export const config = { api: { bodyParser: false } };

async function readRawBody(req: any): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const secret = process.env.WHOP_WEBHOOK_SECRET?.trim();
  if (!secret) return res.status(503).json({ error: 'Whop webhook secret is not configured.' });
  try {
    const rawBody = await readRawBody(req);
    const headers = {
      webhookId: String(req.headers['webhook-id'] ?? ''),
      webhookTimestamp: String(req.headers['webhook-timestamp'] ?? ''),
      webhookSignature: String(req.headers['webhook-signature'] ?? ''),
    };
    const signature = verifyWhopWebhookSignature(rawBody, headers, secret);
    if (!signature.valid) return res.status(401).json({ error: 'Invalid Whop webhook signature.' });

    const event = JSON.parse(rawBody) as { id?: string; type?: string; account_id?: string; data?: Record<string, any> };
    if ((event.type === 'transfer.completed' || event.type === 'transfer.failed') && event.data?.id) {
      const bookingId = String(event.data.metadata?.booking_id ?? '');
      if (!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) {
        return res.status(200).json({ received: true, ignored: true });
      }
      const db = adminDb();
      const bookingRef = db.collection('bookings').doc(bookingId);
      const settlementStatus = resolvePayoutSettlementStatus(event.type, event.data.status);
      const completed = settlementStatus === 'paid';
      if (settlementStatus === 'processing') return res.status(200).json({ received: true, ignored: true });
      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(bookingRef);
        if (!fresh.exists) return;
        const current = fresh.data()!;
        // Match the exact transfer created for this booking; never trust a
        // webhook's metadata alone to credit an unrelated booking.
        if (String(current.payoutTransferId ?? '') !== String(event.data!.id)) return;
        if (current.payoutStatus === 'paid' || current.payoutStatus === 'failed') return;
        tx.update(bookingRef, {
          payoutStatus: completed ? 'paid' : 'failed',
          payoutProcessingAt: null,
          ...(completed ? { status: 'completed', payoutSettledAt: new Date() } : { payoutFailedAt: new Date() }),
          updatedAt: new Date(),
        });
      });
      return res.status(200).json({ received: true, payoutStatus: completed ? 'paid' : 'failed' });
    }

    if ((event.type === 'membership.went_invalid' || event.type === 'membership.deactivated') && event.data?.id) {
      const db = adminDb();
      const membershipId = String(event.data.id);
      const matches = await db.collection('subscriptions').where('whopMembershipId', '==', membershipId).limit(1).get();
      if (!matches.empty) {
        const subDoc = matches.docs[0];
        const userId = String(subDoc.data().userId ?? '');
        const now = new Date();
        await subDoc.ref.update({ status: 'cancelled', updatedAt: now });
        const providerRef = db.collection('providers').doc(userId);
        const providerSnap = await providerRef.get();
        if (providerSnap.exists && providerSnap.data()?.ownerId === userId) {
          await providerRef.update({ whopPlanTier: 'starter', updatedAt: now });
        }
        return res.status(200).json({ received: true, subscriptionStatus: 'cancelled' });
      }
      return res.status(200).json({ received: true, ignored: true });
    }

    if (event.type !== 'payment.succeeded' || !event.data?.id) {
      return res.status(200).json({ received: true, ignored: true });
    }
    // Whop's signed payment.succeeded webhook already contains the complete
    // Payment resource. Do not make a second GET request: test deliveries may
    // use synthetic IDs, and the event itself is the signed source of truth.
    const payment = event.data as {
      id?: string; account_id?: string; checkout_configuration_id?: string | null;
      status?: string; substatus?: string; currency?: string;
      amount_charged?: { amount?: string | number; currency?: string };
      refunded_amount?: { amount?: string | number } | null; auto_refunded?: boolean;
      metadata?: Record<string, unknown> | null; membership_id?: string | null;
    };
    const companyId = process.env.WHOP_COMPANY_ID?.trim();
    const paidAmount = Number(payment.amount_charged?.amount);
    const refundedAmount = Math.abs(Number(payment.refunded_amount?.amount ?? 0));
    if (!companyId || payment.account_id !== companyId || payment.substatus !== 'succeeded' ||
        !Number.isFinite(paidAmount) || paidAmount === 0 ||
        !Number.isFinite(refundedAmount) || refundedAmount > 0 || payment.auto_refunded === true) {
      return res.status(200).json({ received: true, ignored: true });
    }
    const metadata = payment.metadata ?? {};
    // Current Whop payment webhook payloads may omit checkout_configuration_id.
    // The signed metadata below is written by our server when creating checkout.
    const checkoutId = String(payment.checkout_configuration_id ?? metadata.checkout_configuration_id ?? '');
    const metadataBookingId = String(metadata.booking_id ?? '');
    const db = adminDb();

    // A verified renewal payment keeps an existing paid membership active.
    // Remember the payment ID so webhook retries cannot extend the period twice.
    const paidMembershipId = String(payment.membership_id ?? '');
    if (/^mem_[A-Za-z0-9_-]{3,}$/.test(paidMembershipId)) {
      const existingSubs = await db.collection('subscriptions')
        .where('whopMembershipId', '==', paidMembershipId).limit(1).get();
      if (!existingSubs.empty) {
        const subDoc = existingSubs.docs[0];
        const sub = subDoc.data();
        const paidCents = Math.round(Math.abs(Number(payment.amount_charged?.amount)) * 100);
        if (paidCents === Number(sub.monthlyPriceCents) &&
            String(sub.lastWhopPaymentId ?? '') !== String(payment.id ?? event.data!.id)) {
          const now = new Date();
          await subDoc.ref.update({
            status: 'active',
            currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            lastWhopPaymentId: String(payment.id ?? event.data!.id),
            updatedAt: now,
          });
          const providerRef = db.collection('providers').doc(String(sub.userId));
          const providerSnap = await providerRef.get();
          if (providerSnap.exists && providerSnap.data()?.ownerId === String(sub.userId)) {
            await providerRef.update({ whopPlanTier: String(sub.planId), updatedAt: now });
          }
          return res.status(200).json({ received: true, subscriptionStatus: 'active', renewal: true });
        }
      }
    }

    // Subscription checkout sessions are created server-side and bind the
    // checkout ID to one seller, plan, and exact expected amount.
    let subscriptionCheckoutRef: DocumentReference | undefined;
    let subscriptionCheckoutSnap: DocumentSnapshot | undefined;
    if (checkoutId) {
      subscriptionCheckoutRef = db.collection('subscriptionCheckouts').doc(checkoutId);
      subscriptionCheckoutSnap = await subscriptionCheckoutRef.get();
    }
    if (!subscriptionCheckoutSnap?.exists && metadata.user_id && metadata.plan_id) {
      // Fallback for Whop webhook versions that omit checkout_configuration_id:
      // resolve only one pending server-created checkout for this user and plan.
      const pendingCandidates = await db.collection('subscriptionCheckouts')
        .where('userId', '==', String(metadata.user_id)).limit(10).get();
      const exactCandidates = pendingCandidates.docs.filter((doc: any) => {
        const item = doc.data();
        return item.status === 'pending' &&
          item.planId === String(metadata.plan_id) &&
          Number(item.amountCents) === Math.round(Math.abs(Number(payment.amount_charged?.amount)) * 100);
      });
      if (exactCandidates.length === 1) {
        subscriptionCheckoutSnap = exactCandidates[0] as DocumentSnapshot;
        subscriptionCheckoutRef = exactCandidates[0].ref as DocumentReference;
      }
    }
    if (subscriptionCheckoutSnap?.exists && subscriptionCheckoutRef) {
      const resolvedSubscriptionCheckoutRef = subscriptionCheckoutRef;
      const pending = subscriptionCheckoutSnap.data()!;
      const resolvedCheckoutId = checkoutId || subscriptionCheckoutSnap.id;
      const userId = String(pending.userId ?? '');
      const planId = String(pending.planId ?? '');
      const membershipId = String(payment.membership_id ?? '');
      const amountCents = Math.round(Math.abs(Number(payment.amount_charged?.amount)) * 100);
      const currency = String(payment.currency ?? payment.amount_charged?.currency ?? '').toLowerCase();
      if (pending.status === 'activated') return res.status(200).json({ received: true, subscriptionStatus: 'active' });
      if (!userId || !['pro', 'studio'].includes(planId) ||
          metadata.user_id !== userId || metadata.plan_id !== planId ||
          amountCents !== Number(pending.amountCents) || currency !== 'usd' ||
          !/^mem_[A-Za-z0-9_-]{3,}$/.test(membershipId)) {
        return res.status(200).json({ received: true, ignored: true });
      }
      const sellerSnap = await db.collection('users').doc(userId).get();
      if (!sellerSnap.exists || sellerSnap.data()?.role !== 'seller') {
        return res.status(200).json({ received: true, ignored: true });
      }
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await db.runTransaction(async (tx) => {
        const freshCheckout = await tx.get(resolvedSubscriptionCheckoutRef);
        if (!freshCheckout.exists || freshCheckout.data()?.status === 'activated') return;
        tx.set(db.collection('subscriptions').doc(userId), {
          userId,
          planId,
          whopMembershipId: membershipId,
          whopCheckoutId: resolvedCheckoutId,
          status: 'active',
          monthlyPriceCents: Number(pending.amountCents),
          currentPeriodEnd: periodEnd,
          createdAt: now,
          updatedAt: now,
        }, { merge: true });
        tx.update(resolvedSubscriptionCheckoutRef, {
          status: 'activated',
          whopPaymentId: String(payment.id ?? event.data!.id),
          whopMembershipId: membershipId,
          activatedAt: now,
          updatedAt: now,
        });
      });
      const providerRef = db.collection('providers').doc(userId);
      const providerSnap = await providerRef.get();
      if (providerSnap.exists && providerSnap.data()?.ownerId === userId) {
        await providerRef.update({ whopPlanTier: planId, updatedAt: now });
      }
      return res.status(200).json({ received: true, subscriptionStatus: 'active', planId });
    }

    let bookingRef: DocumentReference | undefined;
    let booking: Record<string, any> | undefined;
    if (metadataBookingId && /^bk_[A-Za-z0-9_-]+$/.test(metadataBookingId)) {
      const bookingSnap = await db.collection('bookings').doc(metadataBookingId).get();
      if (bookingSnap.exists) {
        bookingRef = bookingSnap.ref;
        booking = bookingSnap.data();
      }
    } else if (checkoutId) {
      const matches = await db.collection('bookings').where('whopCheckoutId', '==', checkoutId).limit(1).get();
      if (!matches.empty) {
        bookingRef = matches.docs[0].ref;
        booking = matches.docs[0].data();
      }
    }
    if (!bookingRef || !booking) return res.status(200).json({ received: true, ignored: true });
    // Whop remains the subscription provider only. New booking payments are handled by NOWPayments.
    if (booking.paymentProvider !== 'nowpayments') return res.status(200).json({ received: true, ignored: true });
    const resolvedBookingRef = bookingRef;
    const amountCents = Math.round(Math.abs(Number(payment.amount_charged?.amount)) * 100);
    const currency = String(payment.currency ?? payment.amount_charged?.currency ?? '').toLowerCase();
    if ((checkoutId && booking.whopCheckoutId !== checkoutId) ||
        !booking.whopCheckoutId || booking.whopCheckoutId === 'pending_payment' ||
        amountCents !== Number(booking.totalCents) || currency !== 'usd' || booking.status !== 'delivered') {
      return res.status(200).json({ received: true, ignored: true });
    }

    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(bookingRef);
      if (!fresh.exists) return;
      const current = fresh.data()!;
      if (current.whopCheckoutId === booking!.whopCheckoutId && current.paymentStatus !== 'paid') {
        tx.update(bookingRef, {
          paymentStatus: 'paid',
          whopPaymentId: String(payment.id ?? event.data!.id),
          payoutStatus: 'pending',
          updatedAt: new Date(),
        });
      }
    });
    await adminDefaultDb().collection('storageBookings').doc(resolvedBookingRef.id).set({
      clientId: String(booking.clientId),
      providerOwnerId: String(booking.providerOwnerId),
      paymentStatus: 'paid',
      updatedAt: new Date(),
    }, { merge: true });
    const payout = await transferBookingToSeller(bookingRef.id);
    return res.status(200).json({ received: true, payoutStatus: payout.status });
  } catch (error) {
    console.error('Whop webhook processing failed:', error);
    return res.status(500).json({ error: 'Webhook processing failed; Whop may retry.' });
  }
}

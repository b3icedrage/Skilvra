import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { calculateBookingPricing } from '../../src/utils/marketplace.js';
import { resolveActiveSellerPlan } from '../../shared/marketplace-ledger.js';
import { createInvoice, isNowPaymentsConfigured } from '../../server/nowpayments.js';
export default async function handler(req:any,res:any) {
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 try {
  const user=await verifyFirebaseRequest(req);
  const bookingId=typeof req.body?.bookingId==='string'?req.body.bookingId:'';
  const payCurrency=typeof req.body?.payCurrency==='string'?req.body.payCurrency:'';
  if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({error:'Invalid booking ID.'});
  if(!isNowPaymentsConfigured()) return res.status(503).json({error:'NOWPayments API key and IPN secret are not configured.'});
  const db=adminDb(),bookingRef=db.collection('bookings').doc(bookingId),snap=await bookingRef.get();
  if(!snap.exists) return res.status(404).json({error:'Booking not found.'});
  const booking=snap.data()!;
  if(booking.clientId!==user.uid) return res.status(403).json({error:'Only the buyer can pay for this booking.'});
  if(booking.status!=='delivered'||booking.paymentStatus!=='pending') return res.status(409).json({error:'This booking is not awaiting payment.'});
  if(!booking.deliverablesExpireAt||booking.deliverablesExpireAt.toDate().getTime()<=Date.now()) return res.status(410).json({error:'Delivery files expired. Ask the seller to submit the work again.'});
  const deliverables=await bookingRef.collection('deliverables').where('expiresAt','>',new Date()).limit(1).get();
  if(deliverables.empty) return res.status(409).json({error:'No active delivery files were found.'});
  if(booking.nowPaymentsInvoiceId&&booking.nowPaymentsInvoiceUrl&&booking.paymentProvider==='nowpayments') return res.status(200).json({checkoutUrl:booking.nowPaymentsInvoiceUrl,invoiceId:booking.nowPaymentsInvoiceId});
  const providerSnap=await db.collection('providers').doc(String(booking.providerId)).get();
  if(!providerSnap.exists) return res.status(409).json({error:'Seller profile unavailable.'});
  const provider=providerSnap.data()!;
  if(provider.ownerId!==booking.providerOwnerId||!Number.isFinite(Number(provider.hourlyRate))) return res.status(409).json({error:'Seller profile does not match this booking.'});
  const seller=await db.collection('users').doc(String(booking.providerOwnerId)).get();
  if(!seller.exists||seller.data()?.role!=='seller') return res.status(403).json({error:'Only a verified seller can receive booking payments.'});
  const sub=await db.collection('subscriptions').doc(String(booking.providerOwnerId)).get();
  const plan=resolveActiveSellerPlan(sub.exists?sub.data():null);
  const pricing=calculateBookingPricing(Number(provider.hourlyRate),Number(booking.durationHours),plan);
  if(Number(booking.subtotalCents)!==pricing.subtotalCents) return res.status(409).json({error:'Seller rate changed. Please create a new booking.'});
  const appUrl=(process.env.APP_URL?.trim()||`${req.protocol}://${req.headers.host}`).replace(/\/$/,'');
  const invoice=await createInvoice({priceAmount:pricing.totalCents,orderId:bookingId,description:`Skilvra service booking ${bookingId}`,payCurrency,callbackUrl:`${appUrl}/api/nowpayments/webhook`,successUrl:`${appUrl}/?payment=success&booking_id=${encodeURIComponent(bookingId)}`,cancelUrl:`${appUrl}/?payment=cancelled&booking_id=${encodeURIComponent(bookingId)}`});
  const invoiceId=String(invoice.id??''),invoiceUrl=String(invoice.invoice_url??'');
  if(!invoiceId||!invoiceUrl||!/^https:\/\//i.test(invoiceUrl)) throw new Error('NOWPayments did not return a valid hosted invoice URL.');
  await bookingRef.update({subtotalCents:pricing.subtotalCents,platformFeeCents:pricing.platformFeeCents,totalCents:pricing.totalCents,sellerPlanId:plan,feeRatePercent:pricing.feeRatePercent,paymentProvider:'nowpayments',nowPaymentsInvoiceId:invoiceId,nowPaymentsInvoiceUrl:invoiceUrl,nowPaymentsPayCurrency:payCurrency.toLowerCase(),payoutStatus:'pending',updatedAt:new Date()});
  return res.status(201).json({checkoutUrl:invoiceUrl,invoiceId});
 } catch(error) {
  if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
  console.error('NOWPayments booking invoice creation failed:',error);
  return res.status(503).json({error:error instanceof Error?error.message:'Unable to create NOWPayments invoice.'});
 }
}

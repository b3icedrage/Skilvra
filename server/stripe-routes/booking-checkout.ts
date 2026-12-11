import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../firebase-admin.js';
import { createDestinationCheckout, retrieveConnectedAccount } from '../stripe.js';
export default async function handler(req:any,res:any) {
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
  try {
    const user=await verifyFirebaseRequest(req);
    const bookingId=typeof req.body?.bookingId==='string'?req.body.bookingId:'';
    if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({error:'Invalid booking ID.'});
    const db=adminDb(),ref=db.collection('bookings').doc(bookingId),snap=await ref.get();
    if(!snap.exists) return res.status(404).json({error:'Booking not found.'});
    const booking=snap.data()!;
    if(booking.clientId!==user.uid) return res.status(403).json({error:'Only the buyer can pay for this booking.'});
    if(booking.status!=='delivered'||booking.paymentStatus!=='pending') return res.status(409).json({error:'This booking is not awaiting payment.'});
    const providerSnap=await db.collection('providers').doc(String(booking.providerId)).get();
    if(!providerSnap.exists) return res.status(409).json({error:'Creator profile not found.'});
    const provider=providerSnap.data()!;
    if(provider.ownerId!==booking.providerOwnerId) return res.status(409).json({error:'Creator profile does not match this booking.'});
    const accountId=String(provider.stripeAccountId??'');
    if(!/^acct_[A-Za-z0-9]+$/.test(accountId)) return res.status(409).json({error:'Creator must connect Stripe before accepting payment.'});\n    const capabilities=await retrieveConnectedAccount(accountId);\n    if(!capabilities.chargesEnabled||!capabilities.payoutsEnabled) return res.status(409).json({error:'Creator must finish Stripe verification and enable charges and payouts before accepting payment.'});
    const amountCents=Math.round(Number(booking.subtotalCents));
    if(!Number.isSafeInteger(amountCents)||amountCents<100) return res.status(409).json({error:'Invalid booking amount.'});
    if(booking.stripeCheckoutSessionId&&booking.stripeCheckoutUrl) return res.status(200).json({checkoutUrl:booking.stripeCheckoutUrl,sessionId:booking.stripeCheckoutSessionId});
    const base=(process.env.APP_URL?.trim()||`${req.headers['x-forwarded-proto']||'https'}://${req.headers.host}`).replace(/\/$/,'');
    const session=await createDestinationCheckout({bookingId,creatorAccountId:accountId,amountCents,currency:String(booking.currency??'usd'),successUrl:`${base}/?payment=success&booking_id=${encodeURIComponent(bookingId)}`,cancelUrl:`${base}/?payment=cancelled&booking_id=${encodeURIComponent(bookingId)}`,creatorName:String(booking.providerName??'Creator')});
    await ref.update({totalCents:amountCents,platformFeeCents:session.platformFeeCents,creatorNetCents:session.creatorTransferCents,paymentProvider:'stripe',stripeCheckoutSessionId:session.id,stripeCheckoutUrl:session.url,updatedAt:new Date()});
    return res.status(201).json({checkoutUrl:session.url,sessionId:session.id,platformFeeCents:session.platformFeeCents,creatorNetCents:session.creatorTransferCents});
  } catch(error) {
    if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
    console.error('Stripe booking checkout failed:',error);
    return res.status(503).json({error:error instanceof Error?error.message:'Unable to create Stripe checkout.'});
  }
}

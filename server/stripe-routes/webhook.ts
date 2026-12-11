import { adminDb, adminDefaultDb } from '../firebase-admin.js';
import { verifyStripeWebhookSignature } from '../stripe.js';
export const config={api:{bodyParser:false}};
async function readRaw(req:any):Promise<string>{if(Buffer.isBuffer(req.body))return req.body.toString('utf8');const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));return Buffer.concat(chunks).toString('utf8');}
export default async function handler(req:any,res:any) {
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
  const secret=process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if(!secret) return res.status(503).json({error:'Stripe webhook secret is not configured.'});
  try {
    const raw=await readRaw(req);
    if(!verifyStripeWebhookSignature(raw,String(req.headers['stripe-signature']??''),secret)) return res.status(401).json({error:'Invalid Stripe webhook signature.'});
    const event=JSON.parse(raw) as {id?:string;type?:string;data?:{object?:Record<string,any>}};
    if(event.type!=='payment_intent.succeeded') return res.status(200).json({received:true,ignored:true});
    const intent=event.data?.object??{},bookingId=String(intent.metadata?.booking_id??'');
    if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(200).json({received:true,ignored:true});
    const db=adminDb(),bookingRef=db.collection('bookings').doc(bookingId),eventRef=db.collection('stripeEvents').doc(String(event.id??''));
    const snap=await bookingRef.get();
    if(!snap.exists) return res.status(200).json({received:true,ignored:true});
    const booking=snap.data()!;
    const providerSnap=await db.collection('providers').doc(String(booking.providerId)).get();
    const creatorAccountId=String(providerSnap.data()?.stripeAccountId??'');
    const expectedFee=Math.round(Number(booking.totalCents)*0.15);
    if(booking.paymentProvider!=='stripe'||Number(intent.amount_received)!==Number(booking.totalCents)||
      String(intent.currency??'').toLowerCase()!==String(booking.currency??'usd').toLowerCase()||
      !creatorAccountId||String(intent.transfer_data?.destination??'')!==creatorAccountId||
      Number(intent.application_fee_amount)!==expectedFee)
      return res.status(200).json({received:true,ignored:true,reason:'Payment does not match booking, creator account or commission.'});
    let markedPaid=false;
    await db.runTransaction(async tx=>{
      const fresh=await tx.get(bookingRef),seen=await tx.get(eventRef);
      if(!fresh.exists||seen.exists)return;
      const current=fresh.data()!;
      if(current.paymentStatus==='paid'||String(current.stripeCheckoutSessionId??'')!==String(intent.metadata?.checkout_session_id??current.stripeCheckoutSessionId??''))return;
      tx.create(eventRef,{eventId:event.id,bookingId,paymentIntentId:intent.id,createdAt:new Date()});
      tx.update(bookingRef,{paymentStatus:'paid',stripePaymentIntentId:String(intent.id??''),payoutStatus:'paid',status:'completed',paidAt:new Date(),payoutSettledAt:new Date(),updatedAt:new Date()});
      markedPaid=true;
    });
    if(markedPaid) await adminDefaultDb().collection('storageBookings').doc(bookingId).set({clientId:String(booking.clientId),providerOwnerId:String(booking.providerOwnerId),paymentStatus:'paid',updatedAt:new Date()},{merge:true});
    return res.status(200).json({received:true,paymentStatus:markedPaid?'paid':'already_processed'});
  } catch(error) {
    console.error('Stripe webhook failed:',error);
    return res.status(500).json({error:'Webhook processing failed; Stripe may retry.'});
  }
}

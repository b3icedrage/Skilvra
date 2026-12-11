import { adminDb, adminDefaultDb } from '../../server/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyNowPaymentsSignature } from '../../server/nowpayments.js';
export const config={api:{bodyParser:false}};
async function readRawBody(req:any):Promise<string>{if(Buffer.isBuffer(req.body))return req.body.toString('utf8');const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));return Buffer.concat(chunks).toString('utf8');}
export default async function handler(req:any,res:any) {
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 try {
  const raw=await readRawBody(req),payload=JSON.parse(raw) as Record<string,any>;
  if(!verifyNowPaymentsSignature(payload,String(req.headers['x-nowpayments-sig']??''))) return res.status(401).json({error:'Invalid NOWPayments IPN signature.'});
  if(payload.payment_id) {
   const paymentId=String(payload.payment_id);
   if(String(payload.payment_status??'').toLowerCase()!=='finished') return res.status(200).json({received:true,ignored:true,paymentStatus:payload.payment_status});
   const verified=payload;
   const orderId=String(verified.order_id??'');
   if(/^skp_[A-Za-z0-9_-]{8,80}$/.test(orderId)) {
    const db=adminDb(),orderRef=db.collection('creatorOrders').doc(orderId),eventRef=db.collection('nowPaymentsEvents').doc(paymentId);
    const orderSnap=await orderRef.get();
    if(!orderSnap.exists) return res.status(200).json({received:true,ignored:true});
    const order=orderSnap.data()!;
    const invoiceId=String(verified.invoice_id??payload.invoice_id??'');
    if(order.paymentProvider!=='nowpayments'||order.invoiceCreationStatus!=='ready'||order.paymentStatus!=='pending'||String(order.nowPaymentsInvoiceId??'')!==invoiceId||
       Math.round(Number(verified.price_amount)*100)!==Number(order.grossCents)||
       String(verified.price_currency??'').toLowerCase()!=='usd') {
      return res.status(200).json({received:true,ignored:true,reason:'Payment does not match stored marketplace invoice.'});
    }
    await db.runTransaction(async tx=>{
      const fresh=await tx.get(orderRef),seen=await tx.get(eventRef);
      if(!fresh.exists||seen.exists)return;
      const current=fresh.data()!;
      if(current.paymentStatus==='paid'||current.paymentProvider!=='nowpayments'||String(current.nowPaymentsInvoiceId??'')!==invoiceId)return;
      tx.create(eventRef,{paymentId,orderId,status:'finished',kind:'creator-marketplace',createdAt:new Date()});
      tx.update(orderRef,{paymentStatus:'paid',nowPaymentsPaymentId:paymentId,payCurrency:String(verified.pay_currency??payload.pay_currency??''),paidAt:new Date(),earningStatus:'pending_settlement',updatedAt:new Date()});
      tx.update(db.collection('creatorProducts').doc(String(current.productId)),{salesCount:FieldValue.increment(1),updatedAt:new Date()});
    });
    return res.status(200).json({received:true,paymentStatus:'paid',earningStatus:'pending_settlement',automaticPayout:false});
   }
   const bookingId=String(verified.order_id??'');
   if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(200).json({received:true,ignored:true});
   const db=adminDb(),bookingRef=db.collection('bookings').doc(bookingId),eventRef=db.collection('nowPaymentsEvents').doc(paymentId);
   const bookingSnap=await bookingRef.get();
   if(!bookingSnap.exists) return res.status(200).json({received:true,ignored:true});
   const booking=bookingSnap.data()!;
   const invoiceId=String(verified.invoice_id??payload.invoice_id??'');
   if(booking.paymentProvider!=='nowpayments'||String(booking.nowPaymentsInvoiceId??'')!==invoiceId||Math.round(Number(verified.price_amount)*100)!==Number(booking.totalCents)||String(verified.price_currency??'').toLowerCase()!=='usd') return res.status(200).json({received:true,ignored:true,reason:'Payment does not match stored booking invoice.'});
   await db.runTransaction(async tx=>{
    const fresh=await tx.get(bookingRef),seen=await tx.get(eventRef);
    if(!fresh.exists||seen.exists) return;
    const current=fresh.data()!;
    if(current.paymentProvider!=='nowpayments'||current.paymentStatus==='paid'||String(current.nowPaymentsInvoiceId??'')!==invoiceId) return;
    tx.create(eventRef,{paymentId,bookingId,status:'finished',createdAt:new Date()});
    tx.update(bookingRef,{paymentStatus:'paid',nowPaymentsPaymentId:paymentId,nowPaymentsPayCurrency:String(verified.pay_currency??payload.pay_currency??''),payoutStatus:'pending',payoutProvider:'nowpayments',paidAt:new Date(),updatedAt:new Date()});
   });
   await adminDefaultDb().collection('storageBookings').doc(bookingId).set({clientId:String(booking.clientId),providerOwnerId:String(booking.providerOwnerId),paymentStatus:'paid',updatedAt:new Date()},{merge:true});
   return res.status(200).json({received:true,paymentStatus:'paid',payoutQueued:true});
  }
  if(payload.id&&payload.status) {
   const payoutId=String(payload.id),batchId=String(payload.batch_withdrawal_id??''),db=adminDb();
   let matches=await db.collection('bookings').where('nowPaymentsPayoutId','==',payoutId).limit(1).get();
   if(matches.empty&&batchId) matches=await db.collection('bookings').where('nowPaymentsPayoutBatchId','==',batchId).limit(1).get();
   if(matches.empty) return res.status(200).json({received:true,ignored:true});
   const bookingRef=matches.docs[0].ref,status=String(payload.status).toUpperCase(),paid=status==='FINISHED',failed=status==='REJECTED'||status==='REJECTED_NOT_CHECKED';
   await db.runTransaction(async tx=>{
    const fresh=await tx.get(bookingRef);if(!fresh.exists)return;const current=fresh.data()!;
    if(String(current.nowPaymentsPayoutId??'')!==payoutId&&(!batchId||String(current.nowPaymentsPayoutBatchId??'')!==batchId))return;
    if(current.payoutStatus==='paid')return;
    tx.update(bookingRef,{payoutStatus:paid?'paid':failed?'failed':'processing',payoutProcessingAt:paid||failed?null:new Date(),...(paid?{status:'completed',payoutSettledAt:new Date()}:failed?{payoutFailedAt:new Date()}:{}),updatedAt:new Date()});
   });
   return res.status(200).json({received:true,payoutStatus:paid?'paid':failed?'failed':'processing'});
  }
  return res.status(200).json({received:true,ignored:true});
 } catch(error) {console.error('NOWPayments webhook processing failed:',error);return res.status(500).json({error:'Webhook processing failed; NOWPayments may retry.'});}
}

import { transferBookingToSeller } from '../../server/payouts.js';
import { adminDb } from '../../server/firebase-admin.js';
export default async function handler(req:any,res:any){
 const secret=process.env.CRON_SECRET?.trim();if(!secret||req.headers.authorization!==`Bearer ${secret}`)return res.status(401).json({error:'Unauthorized'});
 try{
  if(process.env.NOWPAYMENTS_PAYOUTS_ENABLED!=='true'||!process.env.NOWPAYMENTS_EMAIL?.trim()||!process.env.NOWPAYMENTS_PASSWORD) return res.status(200).json({processed:0,skipped:true,reason:'NOWPayments payouts are not enabled or payout credentials are missing.'});
  const snapshot=await adminDb().collection('bookings').where('paymentProvider','==','nowpayments').limit(100).get();
  const pending=snapshot.docs.filter(doc=>doc.data().paymentStatus==='paid'&&doc.data().payoutStatus==='pending').slice(0,3);
  const results=[];for(const doc of pending){const result=await transferBookingToSeller(doc.id);results.push({bookingId:doc.id,status:result.status,reason:result.reason});}
  return res.status(200).json({processed:results.length,results});
 }catch(error){console.error('NOWPayments payout cron failed:',error);return res.status(500).json({error:error instanceof Error?error.message:'Payout worker failed.'});}
}

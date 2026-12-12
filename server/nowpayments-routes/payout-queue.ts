import { adminDb, FirebaseRequestAuthError, verifyFirebaseRequest } from '../../server/firebase-admin.js';

const OWNER_EMAIL = 'kipkiruibrian102198@gmail.com';

async function requireAdmin(req:any) {
  const user=await verifyFirebaseRequest(req);
  const adminRecord=await adminDb().collection('admins').doc(user.uid).get();
  if(!adminRecord.exists && String(user.email??'').toLowerCase()!==OWNER_EMAIL) {
    throw new FirebaseRequestAuthError(403,'Administrator access is required.');
  }
  return user;
}

export default async function handler(req:any,res:any) {
  try {
    await requireAdmin(req);
    const db=adminDb();
    if(req.method==='GET') {
      const snapshot=await db.collection('creatorPayouts').where('status','in',['ready_manual','awaiting_wallet']).limit(100).get();
      const items=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
      return res.status(200).json({items,automaticTransfers:false});
    }
    if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
    const bookingId=typeof req.body?.bookingId==='string'?req.body.bookingId:'';
    const reference=typeof req.body?.transactionReference==='string'?req.body.transactionReference.trim():'';
    if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({error:'Invalid booking ID.'});
    if(reference.length<4||reference.length>200) return res.status(400).json({error:'Enter the confirmed NOWPayments payout ID or blockchain transaction reference.'});
    const payoutRef=db.collection('creatorPayouts').doc(bookingId);
    const bookingRef=db.collection('bookings').doc(bookingId);
    await db.runTransaction(async tx=>{
      const payoutSnap=await tx.get(payoutRef);
      const bookingSnap=await tx.get(bookingRef);
      if(!payoutSnap.exists||!bookingSnap.exists) throw new Error('Payout ledger entry or booking was not found.');
      const payout=payoutSnap.data()!;
      if(payout.status==='paid_manual') {
        if(payout.transactionReference!==reference) throw new Error('This payout was already recorded with a different reference.');
        return;
      }
      if(payout.status!=='ready_manual') throw new Error('This payout is not ready. Confirm the creator wallet and verified payment first.');
      if(!payout.walletAddress||!payout.payoutCurrency) throw new Error('Creator payout wallet is missing; the creator must save a validated wallet first.');
      if(bookingSnap.data()?.paymentStatus!=='paid') throw new Error('A verified buyer payment is required.');
      tx.update(payoutRef,{status:'paid_manual',transactionReference:reference,settlementMethod:'manual_nowpayments_dashboard',settledAt:new Date(),updatedAt:new Date()});
      tx.update(bookingRef,{payoutStatus:'paid',manualPayoutReference:reference,payoutSettlementMethod:'manual_nowpayments_dashboard',payoutSettledAt:new Date(),updatedAt:new Date()});
    });
    return res.status(200).json({recorded:true,bookingId,transactionReference:reference});
  } catch(error) {
    if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
    return res.status(409).json({error:error instanceof Error?error.message:'Could not update payout ledger.'});
  }
}

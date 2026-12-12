import { adminDb, FirebaseRequestAuthError, verifySellerRequest } from '../../server/firebase-admin.js';
import { validatePayoutAddress } from '../../server/nowpayments.js';
export default async function handler(req:any,res:any) {
 try {
  const {user}=await verifySellerRequest(req);
  const walletRef=adminDb().collection('sellerPayoutSettings').doc(user.uid);
  if(req.method==='GET') {
   const snap=await walletRef.get(),data=snap.data()??{};
   return res.status(200).json({address:String(data.walletAddress??''),currency:String(data.payoutCurrency??'')});
  }
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
  const address=typeof req.body?.address==='string'?req.body.address.trim():'';
  const currency=typeof req.body?.currency==='string'?req.body.currency.trim().toLowerCase():'';
  if(!address||address.length>200) return res.status(400).json({error:'Enter a valid wallet address.'});
  const ticker=await validatePayoutAddress(address,currency);
  const db=adminDb();
  await walletRef.set({userId:user.uid,walletAddress:address,payoutCurrency:ticker,walletValidatedAt:new Date(),updatedAt:new Date()},{merge:true});
  const waiting=await db.collection('creatorPayouts').where('creatorId','==',user.uid).where('status','==','awaiting_wallet').limit(100).get();
  if(!waiting.empty){const batch=db.batch();waiting.docs.forEach(item=>batch.update(item.ref,{walletAddress:address,payoutCurrency:ticker,status:'ready_manual',updatedAt:new Date()}));await batch.commit();}
  return res.status(200).json({address,currency:ticker,queuedPayoutsUpdated:waiting.size,message:'Wallet validated and saved privately.'});
 } catch(error) {
  if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
  console.error('NOWPayments seller wallet setup failed:',error);
  return res.status(503).json({error:error instanceof Error?error.message:'Could not validate payout wallet.'});
 }
}

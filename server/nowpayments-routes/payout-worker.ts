import { adminDb } from '../firebase-admin.js';

// Deliberately accounting-only. Do not submit real transfers until a compliant
// NOWPayments payout connection and its IP/2FA requirements are configured.
export default async function handler(req:any,res:any){
 const secret=process.env.CRON_SECRET?.trim();
 if(!secret||req.headers.authorization!==`Bearer ${secret}`) return res.status(401).json({error:'Unauthorized'});
 try {
  const snapshot=await adminDb().collection('creatorPayouts').where('status','==','ready_manual').limit(100).get();
  return res.status(200).json({queued:snapshot.size,processed:0,automaticTransfers:false,reason:'Payouts are recorded for administrator review; no funds are sent by this worker.'});
 } catch(error) {
  console.error('NOWPayments payout queue check failed:',error);
  return res.status(500).json({error:'Could not read the creator payout queue.'});
 }
}

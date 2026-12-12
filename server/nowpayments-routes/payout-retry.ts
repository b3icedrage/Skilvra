import { FirebaseRequestAuthError, verifySellerRequest } from '../../server/firebase-admin.js';
export default async function handler(req:any,res:any) {
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 try {
  await verifySellerRequest(req);
  return res.status(409).json({error:'Creator payouts are tracked in the Skilvra payout ledger. Sellers cannot trigger transfers or retry payments themselves.'});
 } catch(error) {
  if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
  return res.status(503).json({error:'Could not verify seller account.'});
 }
}

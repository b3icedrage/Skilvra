import { adminDb, FirebaseRequestAuthError, verifySellerRequest } from '../../server/firebase-admin.js';
import { transferBookingToSeller } from '../../server/payouts.js';
export default async function handler(req:any,res:any) {
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 try {
  const {user}=await verifySellerRequest(req);
  const bookingId=typeof req.body?.bookingId==='string'?req.body.bookingId:'';
  if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({error:'Invalid booking ID.'});
  const snap=await adminDb().collection('bookings').doc(bookingId).get();
  if(!snap.exists) return res.status(404).json({error:'Booking not found.'});
  const booking=snap.data()!;
  if(booking.providerOwnerId!==user.uid) return res.status(403).json({error:'Only the assigned seller can request this payout.'});
  if(booking.paymentProvider!=='nowpayments'||booking.paymentStatus!=='paid') return res.status(409).json({error:'A verified NOWPayments payment is required before payout.'});
  const result=await transferBookingToSeller(bookingId);
  return res.status(200).json(result);
 } catch(error) {
  if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
  return res.status(503).json({error:error instanceof Error?error.message:'Payout request failed.'});
 }
}

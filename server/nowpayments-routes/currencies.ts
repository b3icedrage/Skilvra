import { adminDb } from '../../server/firebase-admin.js';
import { getSupportedCurrencies, isNowPaymentsConfigured } from '../../server/nowpayments.js';
export default async function handler(req:any,res:any) {
 if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
 if(!isNowPaymentsConfigured()) return res.status(503).json({error:'NOWPayments is not configured.'});
 try {
  const available=await getSupportedCurrencies();
  const bookingId=typeof req.query?.bookingId==='string'?req.query.bookingId:'';
  if(bookingId) {
   if(!/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return res.status(400).json({error:'Invalid booking ID.'});
   const booking=await adminDb().collection('bookings').doc(bookingId).get();
   if(!booking.exists||booking.data()?.status!=='delivered') return res.status(404).json({error:'Booking not found or not ready for payment.'});
   const sellerId=String(booking.data()?.providerOwnerId??'');
   const wallet=await adminDb().collection('sellerPayoutSettings').doc(sellerId).get();
   const selected=String(wallet.data()?.payoutCurrency??'');
   const exact=available.filter(item=>item.currency===selected); const legacy=exact.length?exact:available.filter(item=>item.currency.startsWith(`${selected} `)); const compatible=legacy.length===1?legacy:exact; return res.status(200).json({currencies:compatible,sellerWalletConfigured:Boolean(wallet.exists&&wallet.data()?.walletAddress)});
  }
  return res.status(200).json({currencies:available});
 } catch(error) {
  console.error('NOWPayments currency lookup failed:',error);
  return res.status(503).json({error:error instanceof Error?error.message:'Could not load supported currencies.'});
 }
}

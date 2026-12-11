import { adminDb, FirebaseRequestAuthError, verifySellerRequest } from '../firebase-admin.js';
import { createAccountLink, createConnectedAccount } from '../stripe.js';
export default async function handler(req:any,res:any) {
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
  try {
    const {user,providerRef,providerData}=await verifySellerRequest(req);
    let accountId=String(providerData.stripeAccountId??'');
    if(!accountId) {
      const requestedCountry=typeof req.body?.countryCode==='string'?req.body.countryCode:'';
      const country=String(requestedCountry||providerData.countryCode||providerData.country||'').trim().toUpperCase();
      if(!/^[A-Z]{2}$/.test(country)) return res.status(400).json({error:'Add your seller country before connecting Stripe.'});
      const email=String(user.email??'');
      if(!email) return res.status(400).json({error:'A verified email is required.'});
      const account=await createConnectedAccount({email,country,userId:user.uid});
      accountId=String(account.id??'');
      if(!/^acct_[A-Za-z0-9]+$/.test(accountId)) throw new Error('Stripe did not return a connected account ID.');
      await providerRef.set({stripeAccountId:accountId,stripeCountryCode:country,stripeOnboardingStatus:'pending',updatedAt:new Date()},{merge:true});
    }
    const base=(process.env.APP_URL?.trim()||'https://skilvra.vercel.app').replace(/\/$/,'');
    const link=await createAccountLink(accountId,`${base}/?stripe=refresh`,`${base}/?stripe=return`);
    return res.status(200).json({url:link.url,accountId});
  } catch(error) {
    if(error instanceof FirebaseRequestAuthError) return res.status(error.statusCode).json({error:error.message});
    console.error('Stripe Connect onboarding failed:',error);
    return res.status(503).json({error:error instanceof Error?error.message:'Unable to start Stripe onboarding.'});
  }
}

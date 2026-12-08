import React from 'react';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

interface LegalPolicyViewProps {
  policy: 'terms' | 'refund';
  onBack: () => void;
}

export function LegalPolicyView({ policy, onBack }: LegalPolicyViewProps) {
  const isRefund = policy === 'refund';
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <article className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <button onClick={onBack} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600"><ArrowLeft className="h-4 w-4" />Back to Oryveka</button>
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">{isRefund ? <ShieldCheck className="h-5 w-5" /> : <FileText className="h-5 w-5" />}</span><div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Oryveka · Payment information</p><h1 className="text-2xl font-bold tracking-tight">{isRefund ? 'Refund & Payment Disputes' : 'Terms of Service Summary'}</h1></div></div>
        <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          This page explains the payment flow currently implemented in Oryveka. It is an operational summary, not a complete, lawyer-reviewed contract or a regulated escrow agreement. Do not describe Oryveka payments as legally held in escrow.
        </div>
        {isRefund ? (
          <div className="mt-7 space-y-5 text-sm leading-7 text-slate-700">
            <section><h2 className="font-semibold text-slate-950">When payment happens</h2><p>Submitting a booking request does not charge the buyer. The provider accepts the request and submits the agreed work. The buyer reviews the delivered work and chooses whether to approve and pay through Whop.</p></section>
            <section><h2 className="font-semibold text-slate-950">Before approving payment</h2><p>Review the deliverables and booking scope carefully before selecting Approve &amp; Pay. If the work is incomplete or materially different from the agreed scope, do not approve payment until the issue is resolved.</p></section>
            <section><h2 className="font-semibold text-slate-950">Payment verification and seller transfer</h2><p>Oryveka verifies successful payment with Whop before initiating the seller transfer. Transfers depend on the provider's Whop account, identity verification, payout method, and Whop's own rules. A transfer may be delayed or require additional seller action.</p></section>
            <section><h2 className="font-semibold text-slate-950">Refunds and disputes</h2><p>Oryveka's current checkout integration does not provide an in-app refund request or dispute-resolution workflow. Refund eligibility, chargebacks, and payment reversals are subject to Whop's applicable policies and any separately agreed terms between the buyer and provider. Keep booking details and delivery records.</p></section>
          </div>
        ) : (
          <div className="mt-7 space-y-5 text-sm leading-7 text-slate-700">
            <section><h2 className="font-semibold text-slate-950">Marketplace bookings</h2><p>Buyers can request services from listed providers. A booking is subject to provider acceptance and the agreed scope, schedule, delivery method, and price.</p></section>
            <section><h2 className="font-semibold text-slate-950">Delivery and payment</h2><p>Providers submit the work through Oryveka. Buyers review the delivered work. When the buyer approves payment, checkout is completed through Whop. Oryveka verifies the payment with Whop and then initiates a transfer to the provider's connected Whop account.</p></section>
            <section><h2 className="font-semibold text-slate-950">Provider payouts</h2><p>Providers must complete Whop's required identity and payout verification. Oryveka cannot guarantee payout timing or country availability. The available balance and withdrawal options are determined by Whop.</p></section>
            <section><h2 className="font-semibold text-slate-950">Accurate listings and conduct</h2><p>Providers are responsible for accurate service descriptions, pricing, availability, and delivery. Buyers should provide clear requirements and review work promptly. Users must not misrepresent credentials, reviews, or completed work.</p></section>
          </div>
        )}
        <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-100 pt-5 text-sm">
          <a href="/terms" className={`rounded-lg px-3 py-2 font-semibold ${!isRefund ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}>Terms summary</a>
          <a href="/refund-policy" className={`rounded-lg px-3 py-2 font-semibold ${isRefund ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}>Refund policy summary</a>
        </div>
      </article>
    </main>
  );
}

import React, { useState } from 'react';
import { BadgeCheck, CalendarDays, ChevronRight, FileText, LogOut, ShieldCheck, Wallet, UserRoundPen, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WhopPlanId } from '../utils/marketplace';
import { WalletConnectButton } from './WalletConnectButton';

type AccountRoute = 'bookings' | 'payouts' | 'subscriptions' | 'directory' | 'profile' | 'legal' | 'admin';

interface AccountDrawerProps {
  open: boolean;
  user: User | null;
  displayName: string;
  planId: WhopPlanId;
  isAdmin?: boolean;
  isSeller: boolean;
  onClose: () => void;
  onNavigate: (route: AccountRoute) => void;
  onSendVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const tierNames: Record<WhopPlanId, string> = { starter: 'Starter', pro: 'Pro Member', studio: 'Studio Team' };
const feeLabels: Record<WhopPlanId, string> = { starter: '8% Fee', pro: '2% Fee', studio: '0% Fee' };

export function AccountDrawer({ open, user, displayName, planId, isAdmin = false, isSeller, onClose, onNavigate, onSendVerification, onSignOut }: AccountDrawerProps) {
  const [sending, setSending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState('');
  if (!open) return null;

  const verify = async () => {
    setSending(true); setMessage('');
    try { await onSendVerification(); setMessage('Verification email sent. Check your inbox.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not send verification email.'); }
    finally { setSending(false); }
  };

  const navigate = (route: AccountRoute) => { onNavigate(route); onClose(); };
  const signOutNow = async () => {
    setSigningOut(true);
    try { await onSignOut(); onClose(); }
    finally { setSigningOut(false); }
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-slate-950/40 backdrop-blur-[2px] md:bg-transparent md:backdrop-blur-0" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Account menu" onClick={(event) => event.stopPropagation()} className="flex h-full w-[85vw] max-w-sm flex-col justify-between overflow-y-auto bg-white shadow-2xl md:mr-4 md:mt-16 md:h-auto md:max-h-[calc(100vh-5rem)] md:w-80 md:rounded-xl md:border md:border-slate-200 md:shadow-xl">
        <div>
          <div className="border-b border-slate-100 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {user?.photoURL ? <img src={user.photoURL} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">{displayName.slice(0, 1).toUpperCase()}</span>}
                <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-950">{displayName}</p><p className="truncate text-xs text-slate-500">{user?.email ?? 'Preview account'}</p></div>
              </div>
              <button onClick={onClose} aria-label="Close account menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            {user?.emailVerified ? <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><BadgeCheck className="h-4 w-4" />Email Verified</span> : user ? <button disabled={sending} onClick={() => void verify()} className="mt-4 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 disabled:opacity-60">{sending ? 'Sending…' : 'Tap to Verify Email'}</button> : <span className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600">Preview account</span>}
            {message && <p role="status" className="mt-2 text-xs text-slate-600">{message}</p>}
          </div>
          <div className="mx-4 mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
            <p className="text-xs font-medium text-indigo-600">Membership</p><p className="mt-1 font-bold text-indigo-950">{tierNames[planId]} ({feeLabels[planId]})</p>
            <button onClick={() => navigate('subscriptions')} className="mt-2 inline-flex items-center text-xs font-semibold text-indigo-700">View plans <ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
          {user && <div className="mx-4 mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="mb-2 text-xs font-semibold text-slate-700">Connected crypto wallet</p><WalletConnectButton user={user} /></div>}
          <nav className="space-y-1 px-2 py-4">
            <button onClick={() => navigate('profile')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold text-indigo-700 hover:bg-indigo-50"><UserRoundPen className="h-5 w-5" />Profile Settings</button>
            <button onClick={() => navigate('bookings')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"><CalendarDays className="h-5 w-5 text-slate-500" />My Bookings</button>
            {isSeller && <button onClick={() => navigate('payouts')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"><Wallet className="h-5 w-5 text-slate-500" />Provider Studio &amp; Payouts</button>}
            <button onClick={() => navigate('legal')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"><FileText className="h-5 w-5 text-slate-500" />Legal &amp; Payment Policy</button>
            {isAdmin && <button onClick={() => navigate('admin')} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"><ShieldCheck className="h-5 w-5 text-slate-500" />Admin Console</button>}
          </nav>
        </div>
        <div className="border-t border-slate-100 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button disabled={signingOut} onClick={() => void signOutNow()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><LogOut className="h-4 w-4" />{signingOut ? 'Signing out…' : 'Sign Out'}</button>
        </div>
      </aside>
    </div>
  );
}

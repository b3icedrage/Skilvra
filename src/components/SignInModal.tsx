import React, { useState } from 'react';
import { X, ArrowRight, ShieldCheck, UserRound, BriefcaseBusiness } from 'lucide-react';

type AccountRole = 'buyer' | 'seller';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoogleSignIn: (role: AccountRole) => Promise<void>;
  onEmailSignUp: (details: { fullName: string; email: string; password: string; role: AccountRole }) => Promise<void>;
  onEmailSignIn: (details: { email: string; password: string }) => Promise<void>;
}

export function SignInModal({
  isOpen,
  onClose,
  onGoogleSignIn,
  onEmailSignUp,
  onEmailSignIn,
}: SignInModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<AccountRole>('buyer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGoogleSignIn(role);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-[2px]"
    >
      <div className="bg-white border border-zinc-200 rounded-xl max-w-md w-full p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 id="signin-modal-title" className="text-xl font-semibold text-zinc-950">
              Sign in or register
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Choose whether you want to hire talent or offer your services.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in modal"
            className="p-2 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mb-5">
          <button type="button" onClick={() => setRole('buyer')} aria-pressed={role === 'buyer'} className={`rounded-lg border p-3 text-left ${role === 'buyer' ? 'border-blue-700 bg-blue-50 ring-1 ring-blue-700' : 'border-zinc-200 hover:bg-zinc-50'}`}><UserRound className="w-5 h-5 mb-2 text-blue-700" /><span className="block text-sm font-semibold">I'm a buyer</span><span className="block text-xs text-zinc-600 mt-1">Find and book services.</span></button>
          <button type="button" onClick={() => setRole('seller')} aria-pressed={role === 'seller'} className={`rounded-lg border p-3 text-left ${role === 'seller' ? 'border-blue-700 bg-blue-50 ring-1 ring-blue-700' : 'border-zinc-200 hover:bg-zinc-50'}`}><BriefcaseBusiness className="w-5 h-5 mb-2 text-blue-700" /><span className="block text-sm font-semibold">I'm a seller</span><span className="block text-xs text-zinc-600 mt-1">Offer services and earn.</span></button>
        </div>

        <div className="flex items-center justify-between mb-3"><span className="text-sm font-semibold text-zinc-800">{mode === 'signup' ? 'Create a new account' : 'Welcome back'}</span><button type="button" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')} className="text-xs font-medium text-blue-700">{mode === 'signup' ? 'Already registered? Sign in' : 'New here? Create account'}</button></div>
        <form onSubmit={(e) => { e.preventDefault(); if (mode === 'signup' && fullName.trim().length < 2) { setError('Enter your full name.'); return; } if (password.length < 8) { setError('Use a password with at least 8 characters.'); return; } setError(null); setLoading(true); const task = mode === 'signup' ? onEmailSignUp({fullName: fullName.trim(), email: email.trim(), password, role}) : onEmailSignIn({email: email.trim(), password}); void task.then(onClose).catch(err => setError(err instanceof Error ? err.message : 'Unable to continue.')).finally(() => setLoading(false)); }} className="space-y-3 mb-4">
          {mode === 'signup' && <input required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Full name" autoComplete="name" className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />}
          <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
          <input required type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password (at least 8 characters)" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg" />
          <button type="submit" disabled={loading} className="w-full px-4 py-3 text-sm font-medium text-white bg-zinc-950 rounded-lg disabled:opacity-60">{loading ? 'Please wait...' : mode === 'signup' ? 'Sign up with email' : 'Sign in with email'}</button>
        </form>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <span>{loading ? 'Connecting to Google...' : 'Continue with Google'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <div className="mt-6 pt-4 border-t border-zinc-100 flex items-start gap-2.5 text-xs text-zinc-500">
          <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
          <p>
            Google sign-in persists your profile, bookings, and Whop membership across devices.
          </p>
        </div>
      </div>
    </div>
  );
}

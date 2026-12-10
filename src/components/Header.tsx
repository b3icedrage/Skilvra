import React from 'react';
import { Bell, CalendarDays, Compass, CreditCard, Home, Sparkles, ShieldCheck, BriefcaseBusiness } from 'lucide-react';
import { MobileHeader } from './MobileHeader';

export type ActiveTab = 'home' | 'directory' | 'onlineServices' | 'localServices' | 'bookings' | 'notifications' | 'payouts' | 'profile' | 'subscriptions' | 'requests' | 'legal' | 'admin';

interface HeaderProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  isSignedIn: boolean;
  hasProfile: boolean;
  isSeller: boolean;
  isAdmin?: boolean;
  unreadNotifications?: number;
  userName?: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenSignIn: () => void;
  onOpenAccount: () => void;
}

export function Header({ activeTab, onNavigate, isSignedIn, hasProfile, isSeller, isAdmin = false, unreadNotifications = 0, userName, searchQuery, onSearchChange, onOpenSignIn, onOpenAccount }: HeaderProps) {
  const navItems = [
    { id: 'home' as ActiveTab, label: '🏠 Home', Icon: Home },
    { id: 'directory' as ActiveTab, label: '🧭 Explore', Icon: Compass },
    { id: 'bookings' as ActiveTab, label: '📦 Bookings', Icon: CalendarDays },
    { id: 'subscriptions' as ActiveTab, label: '💎 Plans', Icon: CreditCard },
    { id: 'requests' as ActiveTab, label: '📝 Requests', Icon: BriefcaseBusiness },
    ...(isAdmin ? [{ id: 'admin' as ActiveTab, label: 'Admin', Icon: ShieldCheck }] : []),
  ];

  return (
    <>
      <MobileHeader userName={userName} searchQuery={searchQuery} onSearchChange={onSearchChange} onOpenAccount={onOpenAccount} />
      <header className="sticky top-0 z-40 hidden border-b border-white/10 bg-[#0B0F19]/95 text-[#F8FAFC] backdrop-blur-xl md:block">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-6">
          <button type="button" onClick={() => onNavigate('home')} className="flex shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white"><Sparkles className="h-4 w-4" /></span>
            <span className="text-xl font-extrabold tracking-tight text-white">Skilvra</span>
          </button>
          <div className="flex items-center rounded-full bg-[#151C2C] p-1">
            <button type="button" onClick={() => onNavigate('onlineServices')} className={`rounded-full px-4 py-2 text-xs font-semibold ${activeTab !== 'localServices' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400'}`}><span className="mr-2 inline-block h-2 w-2 rounded-full bg-indigo-400 shadow-[0_0_8px_#818CF8]" />Online</button>
            <button type="button" onClick={() => onNavigate('localServices')} className={`rounded-full px-4 py-2 text-xs font-semibold ${activeTab === 'localServices' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400'}`}>Local</button>
          </div>
          <div className="relative hidden min-w-[220px] max-w-sm flex-1 md:block">
            <input value={searchQuery} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search services or providers..." aria-label="Search services or providers" className="w-full rounded-full bg-[#151C2C] py-2.5 pl-4 pr-4 text-sm outline-none ring-indigo-500/20 placeholder:text-slate-400 focus:ring-2" />
          </div>
          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {navItems.map(({ id, label, Icon }) => <button key={id} type="button" onClick={() => onNavigate(id)} aria-current={activeTab === id ? 'page' : undefined} className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold ${activeTab === id ? 'bg-indigo-500/15 text-indigo-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><Icon className="h-4 w-4" />{label}</button>)}
            {isSeller && <button type="button" onClick={() => onNavigate('profile')} aria-current={activeTab === 'profile' ? 'page' : undefined} className={`rounded-full px-3 py-2 text-sm font-semibold ${activeTab === 'profile' ? 'bg-indigo-500/15 text-indigo-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>Seller Profile</button>}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => onNavigate('notifications')} aria-label="Notifications" className="relative rounded-full p-2 text-slate-400 hover:bg-[#151C2C]"><Bell className="h-5 w-5" />{unreadNotifications > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}</button>
            {isSignedIn ? <button type="button" onClick={onOpenAccount} aria-label={`Open account menu for ${userName || 'user'}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700 ring-1 ring-indigo-100">{userName?.trim()?.[0]?.toUpperCase() || 'U'}</button> : <button type="button" onClick={onOpenSignIn} className="rounded-full bg-gradient-to-r from-indigo-600 to-pink-600 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110">Sign in</button>}
          </div>
        </div>
      </header>
    </>
  );
}

import React from 'react';
import { Compass, MessageCircle, ShoppingBag, UserRound, ClipboardList } from 'lucide-react';

export type MobileNavTab = 'explore' | 'orders' | 'requests' | 'messages' | 'account';

interface FixedBottomNavProps {
  active: MobileNavTab;
  orderCount: number;
  onNavigate: (tab: Exclude<MobileNavTab, 'account'>) => void;
  onAccount: () => void;
}

const tabs = [
  { id: 'explore', label: '🧭 Explore', Icon: Compass },
  { id: 'orders', label: '📦 Orders', Icon: ShoppingBag },
  { id: 'requests', label: '📝 Requests', Icon: ClipboardList },
  { id: 'messages', label: '💬 Messages', Icon: MessageCircle },
] as const;

export function FixedBottomNav({ active, orderCount, onNavigate, onAccount }: FixedBottomNavProps) {
  return (
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0B0F19]/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] text-slate-400 shadow-[0_-12px_32px_rgba(0,0,0,0.24)] backdrop-blur-lg md:hidden">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {tabs.map(({ id, label, Icon }) => {
          const selected = active === id;
          return (
            <button key={id} type="button" onClick={() => onNavigate(id)} aria-current={selected ? 'page' : undefined} className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${selected ? 'text-indigo-200' : 'text-slate-400 hover:text-slate-100'}`}>
              <span className="relative">
                <Icon className="h-5 w-5" />
                {id === 'orders' && orderCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-pink-600 px-1 text-[9px] font-bold leading-none text-white">{orderCount > 9 ? '9+' : orderCount}</span>}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
        <button type="button" onClick={onAccount} aria-current={active === 'account' ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${active === 'account' ? 'text-indigo-200' : 'text-slate-400 hover:text-slate-100'}`}>
          <UserRound className="h-5 w-5" /><span>👤 Account</span>
        </button>
      </div>
    </nav>
  );
}

import React from 'react';
import { Bell, CalendarCheck, CheckCheck, CreditCard, MessageCircle, ShieldCheck } from 'lucide-react';

export interface AppNotification {
  id: string;
  bookingId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

interface NotificationsViewProps {
  notifications: AppNotification[];
  onOpenBooking: () => void;
  onMarkRead: (notificationId: string) => Promise<void>;
}

function notificationIcon(type: string) {
  if (type.includes('payment') || type.includes('payout')) return CreditCard;
  if (type.includes('deliver')) return ShieldCheck;
  if (type.includes('message')) return MessageCircle;
  if (type.includes('booking')) return CalendarCheck;
  return Bell;
}

export function NotificationsView({ notifications, onOpenBooking, onMarkRead }: NotificationsViewProps) {
  const unread = notifications.filter((item) => !item.read).length;
  return (
    <section className="min-h-screen bg-[#0B0F19] px-4 py-8 text-[#F8FAFC] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-end justify-between gap-3 border-b border-white/10 pb-5">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Your activity</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight">Notifications</h1><p className="mt-1 text-sm text-slate-400">Booking requests, delivery updates and payment activity.</p></div>
          <span className="rounded-full border border-indigo-400/25 bg-indigo-400/10 px-3 py-1.5 text-xs font-bold text-indigo-200">{unread} unread</span>
        </header>
        {notifications.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#151C2C] px-6 py-14 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-300"><Bell className="h-6 w-6"/></span><h2 className="mt-4 font-bold">You're all caught up</h2><p className="mt-2 text-sm text-slate-400">New booking activity and account updates will appear here.</p><button type="button" onClick={onOpenBooking} className="mt-5 rounded-xl bg-gradient-to-r from-indigo-600 to-pink-600 px-4 py-2.5 text-xs font-bold text-white">View bookings</button></div>
        ) : (
          <div className="space-y-3">
            {notifications.map((item) => {
              const Icon = notificationIcon(item.type);
              return <article key={item.id} className={`rounded-2xl border p-4 transition-colors ${item.read ? 'border-white/10 bg-[#151C2C]' : 'border-indigo-400/30 bg-gradient-to-br from-indigo-500/10 to-pink-500/[0.06]'}`}>
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0B0F19] text-indigo-200"><Icon className="h-5 w-5"/></span>
                  <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-bold">{item.title}</h2>{!item.read&&<span className="rounded-full bg-indigo-400/15 px-2 py-0.5 text-[10px] font-bold text-indigo-200">NEW</span>}</div><p className="mt-1 text-sm leading-6 text-slate-300">{item.message}</p><time className="mt-2 block text-[11px] text-slate-500" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></div>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-white/[0.07] pt-3">
                  {!item.read&&<button type="button" onClick={()=>void onMarkRead(item.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5"><CheckCheck className="h-3.5 w-3.5"/>Mark read</button>}
                  <button type="button" onClick={onOpenBooking} className="rounded-lg bg-gradient-to-r from-indigo-600 to-pink-600 px-3 py-2 text-xs font-bold text-white">View bookings</button>
                </div>
              </article>;
            })}
          </div>
        )}
      </div>
    </section>
  );
}

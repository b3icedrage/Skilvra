import React, { useEffect, useRef, useState } from 'react';
import { auth, collection, db, addDoc, doc, setDoc, onSnapshot, orderBy, query, serverTimestamp } from '../firebase';
import type { ServiceBooking } from '../utils/marketplace';
import { MessageCircle, Send, X } from 'lucide-react';

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: { toDate?: () => Date };
}

interface BookingChatProps {
  booking: ServiceBooking;
  currentUserId: string;
  onClose: () => void;
}

export function BookingChat({ booking, currentUserId, onClose }: BookingChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const isParticipant = currentUserId === booking.clientId || currentUserId === booking.providerOwnerId;
  const otherName = currentUserId === booking.clientId ? booking.providerName : booking.clientName;

  useEffect(() => {
    if (!isParticipant || !currentUserId || currentUserId.startsWith('preview_')) return;
    const messagesQuery = query(collection(db, 'conversations', booking.id, 'messages'), orderBy('createdAt', 'asc'));
    return onSnapshot(messagesQuery, (snapshot) => {
      setMessages(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as ChatMessage)));
    }, () => setError('Messages could not be loaded. Check your connection and account permissions.'));
  }, [booking.id, currentUserId, isParticipant]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending || !isParticipant) return;
    if (currentUserId.startsWith('preview_')) {
      setError('Sign in with a verified account to message about a booking.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await addDoc(collection(db, 'conversations', booking.id, 'messages'), {
        senderId: currentUserId,
        senderName: (auth.currentUser?.displayName || 'Guildwork member').slice(0, 80),
        text: text.slice(0, 2000),
        createdAt: serverTimestamp(),
      });
      const recipientId = currentUserId === booking.clientId ? booking.providerOwnerId : booking.clientId;
      const notificationId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      try {
        await setDoc(doc(db, 'notifications', notificationId), {
          id: notificationId, recipientId, bookingId: booking.id, type: 'message',
          title: 'New booking message', message: `${auth.currentUser?.displayName || 'A member'} sent a message about: ${booking.taskSummary.slice(0, 90)}`.slice(0, 300),
          read: false, createdAt: serverTimestamp(),
        });
      } catch (notificationError) { console.warn('Message sent; notification could not be created.', notificationError); }
      setDraft('');
    } catch {
      setError('Message not sent. Verify your email and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Booking conversation">
      <section className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0B0F19] text-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-center justify-between border-b border-white/10 bg-[#151C2C] px-5 py-4">
          <div className="min-w-0"><p className="text-xs text-slate-400">Booking conversation</p><h2 className="truncate font-bold">{otherName || 'Marketplace member'}</h2><p className="truncate text-xs text-slate-500">{booking.taskSummary}</p></div>
          <button type="button" onClick={onClose} aria-label="Close chat" className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-56 flex-1 space-y-3 overflow-y-auto px-4 py-5">
          {messages.length === 0 && <div className="py-10 text-center"><MessageCircle className="mx-auto h-8 w-8 text-indigo-300" /><p className="mt-3 text-sm font-semibold">Start the conversation</p><p className="mt-1 text-xs text-slate-400">Keep booking details and updates in one place.</p></div>}
          {messages.map((message) => {
            const mine = message.senderId === currentUserId;
            return <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}><article className={`max-w-[85%] rounded-2xl px-4 py-3 ${mine ? 'bg-gradient-to-br from-indigo-600 to-pink-600 text-white' : 'border border-white/10 bg-[#151C2C] text-slate-100'}`}><p className="mb-1 text-[10px] font-semibold opacity-75">{mine ? 'You' : message.senderName}</p><p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p><time className="mt-1 block text-right text-[10px] opacity-60">{message.createdAt?.toDate?.()?.toLocaleString?.() ?? 'Sending…'}</time></article></div>;
          })}
          <div ref={endRef} />
        </div>
        {error && <p role="alert" className="px-4 pb-2 text-xs text-rose-300">{error}</p>}
        <form onSubmit={send} className="flex gap-2 border-t border-white/10 bg-[#151C2C] p-3">
          <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder="Write a message…" aria-label="Write a message" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0F19] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400" />
          <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-pink-600 text-white shadow-lg shadow-indigo-950/40 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
        </form>
      </section>
    </div>
  );
}

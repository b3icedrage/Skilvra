import React, { useEffect, useRef, useState } from 'react';
import { auth, db, createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, googleProvider, updateProfile, signOut, onAuthStateChanged, collection, query, where, getDocs, doc, setDoc, deleteDoc, serverTimestamp, type User, isFirebaseConfigured } from './firebase';
import { ArrowUp, BarChart3, BriefcaseBusiness, ClipboardCopy, Download, FileSpreadsheet, GraduationCap, Menu, MessageSquare, Palette, Plus, RefreshCw, Settings2, Sparkles, Trash2, Workflow, X, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { formatDatasetProfile, profileDataset, type DatasetProfile } from './lib/data-insights';

type Tool = 'assistant' | 'business' | 'creative' | 'automation' | 'data' | 'career';
type Msg = { role: 'user' | 'assistant'; content: string };
type SavedConversation = { id: string; title: string; studio: Tool; messages: Msg[]; updatedAt?: number };
type Usage = { plan: string; used: number; limit: number; remaining: number };
type ToolInfo = { id: Tool; title: string; subtitle: string; description: string; icon: typeof Sparkles; image: string; accent: string };
const tools: ToolInfo[] = [
  { id: 'assistant', title: 'AI Assistant', subtitle: 'Think, research and solve', description: 'A helpful partner for questions, planning, explanations and everyday problem-solving.', icon: MessageSquare, image: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=1000&q=85', accent: 'from-violet-500/70' },
  { id: 'business', title: 'Business Studio', subtitle: 'Turn ideas into action', description: 'Shape business ideas, build launch plans, budgets, brands and marketing strategies.', icon: BriefcaseBusiness, image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1000&q=85', accent: 'from-blue-500/70' },
  { id: 'creative', title: 'Creative Studio', subtitle: 'Make something brilliant', description: 'Create social content, campaigns, presentations, documents and fresh ideas.', icon: Palette, image: 'https://images.unsplash.com/photo-1558655146-9f40138edfeb?auto=format&fit=crop&w=1000&q=85', accent: 'from-fuchsia-500/70' },
  { id: 'automation', title: 'Automation Studio', subtitle: 'Make busywork disappear', description: 'Design workflows with triggers, steps, conditions and connected tools.', icon: Workflow, image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=85', accent: 'from-cyan-500/70' },
  { id: 'data', title: 'Data Studio', subtitle: 'Find the story in your data', description: 'Explore files, spot patterns, explain numbers and create clear reports.', icon: BarChart3, image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1000&q=85', accent: 'from-emerald-500/70' },
  { id: 'career', title: 'Learning & Career', subtitle: 'Grow your next opportunity', description: 'Learn skills, improve your CV, prepare for interviews and study smarter.', icon: GraduationCap, image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=85', accent: 'from-amber-500/70' },
];
const ideas: Record<Tool, string[]> = {
  assistant: ['Help me plan my week', 'Explain a difficult topic simply', 'Research an idea and summarize it', 'Help me make a tough decision'],
  business: ['Build a business plan for my idea', 'Create a simple launch strategy', 'Help me price my product', 'Plan a month of marketing'],
  creative: ['Write a launch announcement', 'Create a 7-day social media plan', 'Draft a professional presentation', 'Give me 10 brand name ideas'],
  automation: ['Design a workflow for new customer enquiries', 'Automate my weekly reporting process', 'Create a task follow-up workflow', 'Map a content publishing workflow'],
  data: ['What insights can I find in my data?', 'Summarize this spreadsheet', 'Find unusual patterns in these numbers', 'Turn my data into a clear report'],
  career: ['Improve my CV for a job application', 'Prepare me for an interview', 'Build a 30-day learning plan', 'Help me choose a career direction'],
};
export default function App() {
  const [active, setActive] = useState<Tool>('assistant');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [notice, setNotice] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileText, setFileText] = useState('');
  const [fileSummary, setFileSummary] = useState('');
  const [fileProfile, setFileProfile] = useState<DatasetProfile | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [firebaseAdminConfigured, setFirebaseAdminConfigured] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [recentConversations, setRecentConversations] = useState<SavedConversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = tools.find(t => t.id === active)!;

  useEffect(() => {
    let alive = true;
    fetch('/api/health').then(async response => {
      if (!response.ok) throw new Error('Health check failed');
      return response.json();
    }).then(d => {
      if (!alive) return;
      setAiConfigured(Boolean(d.aiConfigured));
      setFirebaseAdminConfigured(typeof d.firebaseAdminConfigured === 'boolean' ? d.firebaseAdminConfigured : true);
    }).catch(() => { if (alive) { setAiConfigured(false); setFirebaseAdminConfigured(false); } });
    if (!isFirebaseConfigured) {
      setUser(null);
      return () => { alive = false; };
    }
    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      if (!alive) return;
      setUser(currentUser);
      setMessages([]);
      setConversationId(null);
      setRecentConversations([]);
      setUsage(null);
      if (!currentUser) return;
      try {
        const snapshot = await getDocs(query(collection(db, 'aiConversations'), where('uid', '==', currentUser.uid)));
        const items = snapshot.docs.map(item => {
          const data = item.data();
          const stamp = data.updatedAt?.toMillis?.() || 0;
          return { id: item.id, title: String(data.title || 'Untitled conversation'), studio: data.studio as Tool, messages: Array.isArray(data.messages) ? data.messages as Msg[] : [], updatedAt: stamp };
        }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 12);
        if (alive) setRecentConversations(items);
      } catch (error) { console.error('Could not load saved conversations', error); }
      try {
        const token = await currentUser.getIdToken();
        const response = await fetch('/api/ai/usage', { headers: { Authorization: 'Bearer ' + token } });
        if (response.ok && alive) setUsage(await response.json());
      } catch (error) { console.error('Could not load AI usage', error); }
    });
    return () => { alive = false; unsubscribe(); };
  }, []);

  async function send(value = prompt, history = messages) {
    const q = value.trim();
    if (!q || busy) return;
    if (!user) { setAuthOpen(true); setNotice('Sign in to save your work and use Skilvra AI.'); return; }
    const next = [...history, { role: 'user' as const, content: q }];
    setMessages(next);
    setPrompt('');
    setBusy(true);
    setNotice('');
    try {
      const fileContext = active === 'data' && fileText ? 'Dataset profile and source excerpt:\n' + fileSummary + '\n\nSource content:\n' + fileText.slice(0, 18000) : '';
      const token = await user.getIdToken();
      const r = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ messages: next.slice(-20), studio: active, context: fileContext }) });
      const responseText = await r.text();
      let d: { error?: string; text?: string; usage?: { used: number; limit: number; plan: string } };
      try {
        d = JSON.parse(responseText) as typeof d;
      } catch {
        const detail = responseText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        throw new Error(detail.slice(0, 240) || `Skilvra server error (${r.status}). Please try again.`);
      }
      if (!r.ok) throw new Error(d.error || `AI service unavailable (${r.status}).`);
      if (typeof d.text !== 'string' || !d.text.trim()) throw new Error('Skilvra received an empty AI response. Please try again.');
      const completed = [...next, { role: 'assistant' as const, content: d.text }];
      setMessages(completed);
      if (d.usage) setUsage({ ...d.usage, remaining: Math.max(0, d.usage.limit - d.usage.used) });
      const id = conversationId || crypto.randomUUID();
      setConversationId(id);
      try {
        await setDoc(doc(db, 'aiConversations', id), {
          uid: user.uid,
          title: (completed.find(m => m.role === 'user')?.content || 'New conversation').slice(0, 160),
          studio: active,
          messages: completed.slice(-20),
          ...(conversationId ? {} : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } catch (saveError) {
        console.error('AI reply succeeded but conversation save failed', saveError);
        setNotice('Your AI reply is ready, but this conversation could not be saved. Check your Firestore rules and connection.');
      }
      setRecentConversations(items => [{ id, title: (completed.find(m => m.role === 'user')?.content || 'New conversation').slice(0, 160), studio: active, messages: completed, updatedAt: Date.now() }, ...items.filter(item => item.id !== id)].slice(0, 12));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not reach AI service.');
    } finally {
      setBusy(false);
    }
  }

  async function pickFile(file?: File) {
    if (!file) return;
    if (file.size > 1_000_000) { setNotice('Choose a file smaller than 1 MB for this analysis session.'); return; }
    if (file.type.startsWith('text/') || /\.(csv|json|md|txt)$/i.test(file.name)) {
      try {
        const raw = (await file.text()).slice(0, 40_000);
        const profile = profileDataset(file.name, raw);
        setFileName(file.name);
        setFileText(raw.slice(0, 18_000));
        setFileSummary(formatDatasetProfile(profile));
        setFileProfile(profile);
        setNotice('File added. Skilvra has prepared a quick data profile for your analysis.');
      } catch {
        setNotice('Skilvra could not read this file. Try a valid CSV, JSON, Markdown or text file.');
      }
    } else {
      setNotice('Supported formats: CSV, JSON, Markdown and plain text. PDF and Excel import are not connected yet.');
    }
  }

  async function handleAuth() {
    setAuthError('');
    if (!isFirebaseConfigured) { setAuthError('Account services are not configured on this preview yet. Add the Firebase web app settings to the deployment environment.'); return; }
    try {
      if (authMode === 'signup') {
        if (authName.trim().length < 2) throw new Error('Enter your name.');
        const credential = await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword);
        await updateProfile(credential.user, { displayName: authName.trim() });
      } else {
        await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword);
      }
      setAuthOpen(false);
      setAuthPassword('');
    } catch (error) { setAuthError(error instanceof Error ? error.message : 'Could not sign in.'); }
  }

  async function handleGoogle() {
    setAuthError('');
    if (!isFirebaseConfigured) { setAuthError('Google sign-in is unavailable until Firebase is configured for this preview.'); return; }
    try { await signInWithPopup(auth, googleProvider); setAuthOpen(false); }
    catch (error) { setAuthError(error instanceof Error ? error.message : 'Google sign-in failed.'); }
  }

  function openConversation(item: SavedConversation) {
    setActive(item.studio);
    setMessages(item.messages);
    setConversationId(item.id);
    setNotice('');
    setMobile(false);
  }

  function changeTool(id: Tool) {
    setActive(id);
    setMessages([]);
    setConversationId(null);
    setNotice('');
    setMobile(false);
  }

  function retryLastResponse() {
    if (busy) return;
    const lastUserIndex = messages.map(message => message.role).lastIndexOf('user');
    if (lastUserIndex < 0) return;
    const lastUserMessage = messages[lastUserIndex];
    void send(lastUserMessage.content, messages.slice(0, lastUserIndex));
  }

  async function copyLatestResponse() {
    const latest = [...messages].reverse().find(message => message.role === 'assistant');
    if (!latest) return;
    try { await navigator.clipboard.writeText(latest.content); setNotice('Latest response copied.'); }
    catch { setNotice('Clipboard access is unavailable in this browser.'); }
  }

  function exportConversation() {
    if (!messages.length) return;
    const transcript = messages.map(message => `${message.role === 'user' ? 'You' : 'Skilvra'}:\n${message.content}`).join('\n\n');
    const blob = new Blob([`Skilvra · ${current.title}\n\n${transcript}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `skilvra-${active}-conversation.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function removeConversation(item: SavedConversation) {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'aiConversations', item.id));
      setRecentConversations(items => items.filter(saved => saved.id !== item.id));
      if (conversationId === item.id) { setMessages([]); setConversationId(null); }
      setNotice('Conversation deleted.');
    } catch (error) {
      console.error('Could not delete conversation', error);
      setNotice('Could not delete this conversation. Check your Firestore rules and try again.');
    }
  }

  return <div className="min-h-screen bg-[#090714] text-slate-100">
    {plansOpen && <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"><div className="w-full max-w-3xl rounded-3xl border border-violet-300/20 bg-[#151124] p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-300">Skilvra plans</p><h2 className="mt-1 text-2xl font-extrabold">Choose how you work</h2><p className="mt-1 text-sm text-slate-400">Paid checkout is being connected. No payment will be taken here.</p></div><button onClick={() => setPlansOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5"><X /></button></div><div className="grid gap-3 md:grid-cols-3"><div className="rounded-2xl border border-white/10 bg-white/[.03] p-4"><p className="text-sm font-bold">Free</p><p className="mt-2 text-2xl font-extrabold">$0</p><p className="mt-2 text-xs leading-5 text-slate-400">40 AI messages each month. Six studios and saved conversations.</p><span className="mt-5 inline-block rounded-lg bg-white/10 px-3 py-2 text-xs text-slate-300">{usage?.plan === 'free' || !usage ? 'Current plan' : 'Available'}</span></div><div className="rounded-2xl border border-violet-300/30 bg-violet-500/[.08] p-4"><p className="text-sm font-bold text-violet-200">Pro</p><p className="mt-2 text-2xl font-extrabold">Coming soon</p><p className="mt-2 text-xs leading-5 text-slate-300">Up to 1,200 AI messages monthly and expanded personal workspace tools.</p><span className="mt-5 inline-block rounded-lg border border-violet-300/20 px-3 py-2 text-xs text-violet-200">Checkout not connected</span></div><div className="rounded-2xl border border-fuchsia-300/20 bg-fuchsia-500/[.06] p-4"><p className="text-sm font-bold text-fuchsia-200">Business</p><p className="mt-2 text-2xl font-extrabold">Coming soon</p><p className="mt-2 text-xs leading-5 text-slate-300">Up to 5,000 AI messages monthly and planned collaboration features.</p><span className="mt-5 inline-block rounded-lg border border-fuchsia-300/20 px-3 py-2 text-xs text-fuchsia-200">Checkout not connected</span></div></div><p className="mt-5 text-[11px] leading-5 text-slate-500">Usage limits are enforced on the server. Pro and Business access will only activate after a verified billing event; selecting a plan here cannot grant paid access.</p></div></div>}
    {authOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-3xl border border-violet-300/20 bg-[#151124] p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-300">Your AI workspace</p><h2 className="mt-1 text-2xl font-extrabold">{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2></div><button onClick={() => setAuthOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5"><X /></button></div>{authError && <p className="mb-3 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-200">{authError}</p>}<form onSubmit={e => { e.preventDefault(); void handleAuth(); }} className="space-y-3">{authMode === 'signup' && <input value={authName} onChange={e => setAuthName(e.target.value)} placeholder="Your name" required className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm outline-none focus:border-violet-400/50" />}<input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="Email address" required className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm outline-none focus:border-violet-400/50" /><input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="Password (8+ characters)" minLength={8} required className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm outline-none focus:border-violet-400/50" /><button className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-sm font-bold">{authMode === 'signup' ? 'Create account' : 'Sign in'}</button></form><button onClick={() => void handleGoogle()} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-200">Continue with Google</button><button onClick={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')} className="mt-4 w-full text-center text-xs text-violet-300">{authMode === 'signup' ? 'Already have an account? Sign in' : 'New to Skilvra? Create account'}</button><p className="mt-5 text-center text-[10px] leading-5 text-slate-500">Your conversations are private to your account. Free includes 40 AI messages per month.</p></div></div>}
    <aside className={'fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-white/[.07] bg-[#0d0a1a] px-4 py-5 transition-transform md:translate-x-0 ' + (mobile ? 'translate-x-0' : '-translate-x-full')}>
      <div className="flex items-center justify-between px-2">
        <button onClick={() => changeTool('assistant')} className="flex items-center gap-3" aria-label="Skilvra home">
          <img src="/skilvra-logo.jpg" alt="Skilvra" className="h-10 w-10 rounded-xl object-cover shadow-lg shadow-violet-900/40" />
          <span className="text-xl font-extrabold tracking-tight">skilvra<span className="text-violet-300">.</span></span>
        </button>
        <button className="md:hidden" onClick={() => setMobile(false)} aria-label="Close menu"><X /></button>
      </div>
      <button onClick={() => { setMessages([]); setConversationId(null); setActive('assistant'); setNotice(''); setMobile(false); }} className="mt-8 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-sm font-bold shadow-lg shadow-violet-950/40"><Plus size={17} /> New conversation</button>
      <p className="mb-3 mt-8 px-2 text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Your workspace</p>
      <nav className="space-y-1">
        {tools.map(t => { const Icon = t.icon; return <button key={t.id} onClick={() => changeTool(t.id)} className={'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ' + (active === t.id ? 'bg-violet-500/15 text-violet-200 ring-1 ring-violet-300/10' : 'text-slate-400 hover:bg-white/5 hover:text-white')}><Icon size={18} /><span className="text-sm font-semibold">{t.title}</span></button>; })}
      </nav>
      {user && recentConversations.length > 0 && <section className="mt-6 min-h-0 flex-1 overflow-y-auto pr-1">
        <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500">Recent conversations</p>
        <div className="space-y-1">{recentConversations.map(item => <div key={item.id} className={'group flex items-center gap-1 rounded-xl ' + (conversationId === item.id ? 'bg-violet-500/10' : 'hover:bg-white/[.04]')}>
          <button onClick={() => openConversation(item)} className="min-w-0 flex-1 px-3 py-2 text-left"><span className="block truncate text-xs font-medium text-slate-300">{item.title}</span><span className="mt-1 block text-[10px] text-slate-500">{tools.find(tool => tool.id === item.studio)?.title || 'AI Assistant'}</span></button>
          <button onClick={() => void removeConversation(item)} aria-label={'Delete ' + item.title} title="Delete conversation" className="mr-1 rounded-lg p-2 text-slate-600 opacity-0 transition hover:bg-red-400/10 hover:text-red-300 group-hover:opacity-100 focus:opacity-100"><Trash2 size={13} /></button>
        </div>)}</div>
      </section>}
      <div className="mt-auto rounded-2xl border border-violet-400/15 bg-gradient-to-br from-violet-500/[.12] to-fuchsia-500/[.05] p-4">
        <div className="flex items-center gap-2 text-sm font-bold"><Zap size={16} className="text-violet-300" /> Skilvra {usage?.plan ? usage.plan[0].toUpperCase()+usage.plan.slice(1) : 'Free'}</div>
        <p className="mt-2 text-xs leading-5 text-slate-400">{usage ? usage.remaining + ' of ' + usage.limit + ' AI messages left this month.' : 'Sign in to track your monthly AI usage.'}</p>
        <button onClick={() => setNotice('Pro and Business checkout will be enabled once a billing provider is connected. Your current plan and data are safe.')} className="mt-3 w-full rounded-lg border border-violet-300/20 bg-violet-400/10 px-3 py-2 text-xs font-bold text-violet-200">View plans · Upgrade</button>
      </div>
      <div className="mt-4 flex items-center gap-2">{user ? <><span className="min-w-0 flex-1 truncate px-2 text-xs text-slate-400">{user.displayName || user.email}</span><button onClick={() => void signOut(auth)} className="rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/5">Sign out</button></> : <button onClick={() => { setAuthMode('signup'); setAuthOpen(true); }} className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/15">Sign in / Create account</button>}</div>
    </aside>

    {mobile && <button aria-label="Close navigation" onClick={() => setMobile(false)} className="fixed inset-0 z-30 bg-black/60 md:hidden" />}
    <main className="min-h-screen md:pl-[260px]">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-white/[.07] bg-[#090714]/90 px-4 backdrop-blur-xl sm:px-7">
        <div className="flex items-center gap-3">
          <button className="md:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><Menu /></button>
          <div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-violet-300">One intelligent workspace</p><h1 className="text-base font-bold">{current.title}</h1></div>
        </div>
        <div className="flex items-center gap-2">{user ? <span className="hidden max-w-[130px] truncate text-xs text-slate-400 sm:inline">{user.displayName || user.email}</span> : <button onClick={() => setAuthOpen(true)} className="rounded-full border border-violet-300/20 px-3 py-1.5 text-[11px] text-violet-200">Sign in</button>}<span className={'rounded-full border px-3 py-1.5 text-[11px] ' + (aiConfigured === true ? 'border-emerald-400/15 bg-emerald-400/5 text-emerald-300' : 'border-amber-400/20 bg-amber-400/5 text-amber-200')}>{aiConfigured === null ? 'Checking services…' : !isFirebaseConfigured ? '● Account setup needed' : !aiConfigured ? '● AI setup needed' : firebaseAdminConfigured === false ? '● Server setup needed' : '● Ready to test'}</span></div>
      </header>
      <div className="sticky top-[72px] z-10 border-b border-white/[.06] bg-[#0d0a1a]/90 px-3 py-2 backdrop-blur-xl sm:px-7">
        <nav aria-label="AI studios" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto rounded-2xl border border-white/[.07] bg-white/[.025] p-1 no-scrollbar">
          {tools.map(tool => <motion.button key={tool.id} type="button" onClick={() => changeTool(tool.id)} whileTap={{ scale: 0.97 }} className={'relative shrink-0 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 ' + (active === tool.id ? 'text-white' : 'text-slate-400 hover:text-white')}>
            {active === tool.id && <motion.span layoutId="skilvra-active-studio" transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-xl border border-violet-300/20 bg-gradient-to-r from-violet-500/25 to-fuchsia-500/20 shadow-[0_0_24px_rgba(139,92,246,.14)]" />}
            <span className="relative z-10">{tool.title}</span>
          </motion.button>)}
        </nav>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-24 pt-7 sm:px-7">
        {!messages.length ? <>
          <section className="relative isolate overflow-hidden rounded-[30px] border border-violet-300/15 bg-[#15102a] shadow-2xl shadow-violet-950/20">
            <div className="absolute inset-0 -z-20 bg-cover bg-center opacity-35" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1800&q=85')" }} />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#100a22] via-[#160e2c]/95 to-[#1d1036]/65" />
            <div className="px-6 py-10 sm:px-10 sm:py-14">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-1.5 text-[10px] font-bold tracking-[.16em] text-violet-200"><Sparkles size={13} /> YOUR AI-POWERED WORKSPACE</div>
              <h2 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">One place to <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">think bigger.</span></h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-slate-200 sm:text-base">Learn something new, grow an idea, create content, understand your data and get everyday work done with Skilvra.</p>
              <div className="mt-7 flex flex-wrap gap-3"><span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/85">One account</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/85">Six AI studios</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/85">Built for everyday life</span></div>
            </div>
          </section>

          <section className="mt-9">
            <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">Explore Skilvra</p><h3 className="mt-1 text-xl font-bold">Your tools, all together</h3></div><span className="text-xs text-slate-500">Choose a studio to begin</span></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {tools.map(t => { const Icon = t.icon; return <button key={t.id} onClick={() => changeTool(t.id)} className="group relative min-h-[230px] overflow-hidden rounded-2xl border border-white/10 bg-[#151124] text-left transition duration-300 hover:-translate-y-1 hover:border-violet-300/35 hover:shadow-xl hover:shadow-violet-950/30">
                <img src={t.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-45 transition duration-500 group-hover:scale-105 group-hover:opacity-60" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090714] via-[#0c0918]/75 to-[#241342]/20" />
                <div className="relative flex min-h-[230px] flex-col justify-end p-5">
                  <span className="mb-auto flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-white backdrop-blur-md"><Icon size={20} /></span>
                  <span className="text-lg font-bold text-white">{t.title}</span><span className="mt-1 text-xs font-semibold text-violet-200">{t.subtitle}</span><span className="mt-2 max-w-sm text-xs leading-5 text-slate-300">{t.description}</span>
                  <span className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-white">Open studio <span className="transition group-hover:translate-x-1">↗</span></span>
                </div>
              </button>; })}
            </div>
          </section>

          <section className="mx-auto mt-10 max-w-4xl rounded-3xl border border-white/[.08] bg-white/[.025] p-5 sm:p-7">
            <div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">A little inspiration</p><h3 className="mt-1 text-lg font-bold">What would you like to get done?</h3></div>
            <div className="grid gap-2 sm:grid-cols-2">{ideas[active].map(s => <button key={s} onClick={() => send(s)} className="rounded-xl border border-white/[.08] bg-white/[.025] p-3 text-left text-xs text-slate-300 transition hover:border-violet-400/30 hover:bg-violet-500/[.06]">{s}<span className="float-right text-violet-300">↗</span></button>)}</div>
          </section>
        </> : <section className="mx-auto max-w-3xl space-y-5">
          <div className="mb-7 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-3"><img src={current.image} alt="" className="h-14 w-16 rounded-xl object-cover" /><div><p className="text-sm font-bold">{current.title}</p><p className="text-xs text-slate-400">{current.subtitle}</p></div></div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">Your conversation · private to your account</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => void copyLatestResponse()} disabled={!messages.some(message => message.role === 'assistant')} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-2 text-[11px] text-slate-300 transition hover:border-violet-300/30 disabled:opacity-40"><ClipboardCopy size={13} /> Copy reply</button>
              <button onClick={exportConversation} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-2 text-[11px] text-slate-300 transition hover:border-violet-300/30"><Download size={13} /> Export</button>
              <button onClick={retryLastResponse} disabled={busy || !messages.some(message => message.role === 'user')} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-2 text-[11px] text-slate-300 transition hover:border-violet-300/30 disabled:opacity-40"><RefreshCw size={13} /> Regenerate</button>
            </div>
          </div>
          {messages.map((m, i) => <div key={i} className={'flex gap-3 ' + (m.role === 'user' ? 'justify-end' : '')}>{m.role === 'assistant' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500"><Sparkles size={16} /></span>}<div className={'max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-7 ' + (m.role === 'user' ? 'bg-violet-600 text-white' : 'border border-white/10 bg-white/[.04] text-slate-200')}>{m.content}</div></div>)}
          {busy && <p className="text-sm text-slate-400">Skilvra is thinking…</p>}
        </section>}

        {!isFirebaseConfigured && <div role="status" className="mx-auto mt-5 max-w-3xl rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs leading-5 text-amber-100">Preview mode: the interface is available, but sign-in and saved conversations need the Firebase web configuration. AI requests also need the server-side Firebase service account and NVIDIA API key.</div>}
        {isFirebaseConfigured && firebaseAdminConfigured === false && <div role="status" className="mx-auto mt-5 max-w-3xl rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs leading-5 text-amber-100">Firebase web sign-in is configured, but the server-side Firebase Admin service account is missing or invalid. Add a valid FIREBASE_SERVICE_ACCOUNT_JSON to the Vercel Preview environment before testing AI chat and usage limits.</div>}
        {notice && <div role="status" className="mx-auto mt-5 max-w-3xl rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">{notice}</div>}

        {active === 'data' && <div className="mx-auto mt-7 max-w-3xl rounded-2xl border border-emerald-300/15 bg-emerald-400/[.04] p-4"><div className="flex items-center gap-3"><FileSpreadsheet className="text-emerald-300" /><div className="flex-1"><p className="text-sm font-semibold">Add a data file</p><p className="text-xs text-slate-500">CSV, JSON, TXT or Markdown · 1 MB max</p></div><button onClick={() => fileRef.current?.click()} className="rounded-lg border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-xs font-bold text-emerald-200">Choose file</button><input ref={fileRef} type="file" accept=".csv,.json,.txt,.md,text/*" className="hidden" onChange={e => void pickFile(e.target.files?.[0])} /></div>{fileName && <><p className="mt-3 text-xs text-emerald-300">Attached: {fileName}</p><pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border border-emerald-300/10 bg-black/20 p-3 text-[11px] leading-5 text-slate-300">{fileSummary}</pre>{fileProfile?.numeric.map(metric => { const maxAbs = Math.max(1, ...metric.samples.map(value => Math.abs(value))); return <div key={metric.column} className="mt-3 rounded-xl border border-emerald-300/10 bg-black/20 p-3"><div className="mb-2 flex items-center justify-between gap-2"><p className="truncate text-xs font-semibold text-emerald-100">{metric.column}</p><p className="shrink-0 text-[10px] text-slate-500">min {metric.min} · max {metric.max}</p></div><div className="flex h-20 items-end gap-1">{metric.samples.map((value, index) => <div key={index} title={String(value)} className="min-w-0 flex-1 rounded-t bg-gradient-to-t from-emerald-600/70 to-emerald-300/80" style={{ height: Math.max(5, Math.abs(value) / maxAbs * 100) + '%' }} />)}</div><p className="mt-2 text-[10px] text-slate-500">First {metric.samples.length} numeric values · average {metric.average.toFixed(2)}</p></div>; })}</>}</div>}
        {active === 'automation' && <div className="mx-auto mt-7 max-w-3xl rounded-2xl border border-cyan-300/10 bg-cyan-400/[.04] p-4 text-xs leading-6 text-slate-400"><b className="text-cyan-200">Workflow design mode.</b> Describe a repetitive task. Skilvra can design triggers, steps, conditions and integrations. Live app connections and execution are not enabled yet.</div>}

        <div className="sticky bottom-3 z-10 mx-auto mt-8 max-w-3xl">
          <div className="rounded-2xl border border-violet-300/20 bg-[#171326] p-2 shadow-2xl focus-within:border-violet-300/40"><textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} rows={2} placeholder={active === 'creative' ? 'What would you like to create?' : active === 'automation' ? 'Describe a task you want to automate...' : active === 'data' ? 'Ask a question about your uploaded data...' : active === 'business' ? 'Tell me about the business you want to build...' : active === 'career' ? 'What would you like to learn or improve?' : 'Ask Skilvra anything...'} className="min-h-[54px] w-full resize-y bg-transparent px-3 py-2 text-sm outline-none placeholder:text-slate-500" /><div className="flex items-center justify-between px-2 pb-1"><span className="text-[10px] text-slate-500"><Sparkles size={13} className="mr-1 inline text-violet-300" /> Skilvra AI · {current.title}</span><button disabled={!prompt.trim() || busy} onClick={() => void send()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 disabled:opacity-40" aria-label="Send message"><ArrowUp size={18} /></button></div></div>
          <p className="mt-2 text-center text-[10px] text-slate-600">AI can make mistakes. Review important information before acting.</p>
        </div>
        <footer className="mt-16 border-t border-white/[.06] pt-5 text-center text-[10px] text-slate-600">© 2026 Skilvra · One workspace. More possibilities.</footer>
      </div>
    </main>
  </div>;
}

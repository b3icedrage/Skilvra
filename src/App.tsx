import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, BarChart3, BriefcaseBusiness, FileSpreadsheet, GraduationCap, Menu, MessageSquare, Palette, Plus, Settings2, Sparkles, Workflow, X, Zap } from 'lucide-react';

type Tool = 'assistant' | 'business' | 'creative' | 'automation' | 'data' | 'career';
type Msg = { role: 'user' | 'assistant'; content: string };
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
const systemPrompts: Record<Tool, string> = {
  assistant: 'You are Skilvra AI Assistant. Help with research, explanations, planning and practical problem solving. Be clear, useful and honest about uncertainty.',
  business: 'You are Skilvra Business Studio. Help people validate ideas, create realistic business plans, budgets, pricing, brands and marketing plans. Be practical and do not promise guaranteed income.',
  creative: 'You are Skilvra Creative Studio. Create polished marketing copy, social posts, emails, documents, presentations and original ideas. Ask only for essential missing details.',
  automation: 'You are Skilvra Automation Architect. Design practical workflows with triggers, actions, conditions and integrations. Clearly distinguish a proposed workflow from one that has actually been connected or executed.',
  data: 'You are Skilvra Data Studio. Analyse the user-provided data carefully, show calculations where useful, explain findings and limitations, and never invent data.',
  career: 'You are Skilvra Learning and Career Coach. Help users learn, study, improve CVs and prepare for interviews. Be encouraging, accurate and practical.',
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
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = tools.find(t => t.id === active)!;

  useEffect(() => {
    let alive = true;
    fetch('/api/health').then(r => r.json()).then(d => { if (alive) setAiConfigured(Boolean(d.aiConfigured)); }).catch(() => { if (alive) setAiConfigured(false); });
    return () => { alive = false; };
  }, []);

  async function send(value = prompt) {
    const q = value.trim();
    if (!q || busy) return;
    const next = [...messages, { role: 'user' as const, content: q }];
    setMessages(next);
    setPrompt('');
    setBusy(true);
    setNotice('');
    try {
      const fileContext = active === 'data' && fileText ? '\n\nUser file ' + fileName + ':\n' + fileText.slice(0, 18000) : '';
      const r = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: next, system: systemPrompts[active] + fileContext }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'AI service unavailable');
      setMessages([...next, { role: 'assistant', content: d.text }]);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not reach AI service.');
    } finally {
      setBusy(false);
    }
  }

  async function pickFile(file?: File) {
    if (!file) return;
    if (file.size > 200000) { setNotice('This first version supports files up to 200 KB.'); return; }
    if (file.type.startsWith('text/') || /\.(csv|json|md|txt)$/i.test(file.name)) {
      setFileName(file.name);
      setFileText((await file.text()).slice(0, 18000));
      setNotice('File added to this analysis session.');
    } else {
      setNotice('This version reads CSV, JSON, Markdown and text files. PDF and Excel parsing are not connected yet.');
    }
  }

  function changeTool(id: Tool) {
    setActive(id);
    setMessages([]);
    setNotice('');
    setMobile(false);
  }

  return <div className="min-h-screen bg-[#090714] text-slate-100">
    <aside className={'fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-white/[.07] bg-[#0d0a1a] px-4 py-5 transition-transform md:translate-x-0 ' + (mobile ? 'translate-x-0' : '-translate-x-full')}>
      <div className="flex items-center justify-between px-2">
        <button onClick={() => changeTool('assistant')} className="flex items-center gap-3" aria-label="Skilvra home">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-900/40"><Sparkles size={22} /></span>
          <span className="text-xl font-extrabold tracking-tight">skilvra<span className="text-violet-300">.</span></span>
        </button>
        <button className="md:hidden" onClick={() => setMobile(false)} aria-label="Close menu"><X /></button>
      </div>
      <button onClick={() => { setMessages([]); setActive('assistant'); setNotice(''); setMobile(false); }} className="mt-8 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-sm font-bold shadow-lg shadow-violet-950/40"><Plus size={17} /> New conversation</button>
      <p className="mb-3 mt-8 px-2 text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Your workspace</p>
      <nav className="space-y-1">
        {tools.map(t => { const Icon = t.icon; return <button key={t.id} onClick={() => changeTool(t.id)} className={'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ' + (active === t.id ? 'bg-violet-500/15 text-violet-200 ring-1 ring-violet-300/10' : 'text-slate-400 hover:bg-white/5 hover:text-white')}><Icon size={18} /><span className="text-sm font-semibold">{t.title}</span></button>; })}
      </nav>
      <div className="mt-auto rounded-2xl border border-violet-400/15 bg-gradient-to-br from-violet-500/[.12] to-fuchsia-500/[.05] p-4">
        <div className="flex items-center gap-2 text-sm font-bold"><Zap size={16} className="text-violet-300" /> Skilvra Free</div>
        <p className="mt-2 text-xs leading-5 text-slate-400">Useful AI tools in one workspace. Premium plans will add higher limits and advanced features.</p>
      </div>
      <button className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-400"><Settings2 size={17} /> Settings <span className="ml-auto text-[10px]">Coming soon</span></button>
    </aside>

    {mobile && <button aria-label="Close navigation" onClick={() => setMobile(false)} className="fixed inset-0 z-30 bg-black/60 md:hidden" />}
    <main className="min-h-screen md:pl-[260px]">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-white/[.07] bg-[#090714]/90 px-4 backdrop-blur-xl sm:px-7">
        <div className="flex items-center gap-3">
          <button className="md:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><Menu /></button>
          <div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-violet-300">One intelligent workspace</p><h1 className="text-base font-bold">{current.title}</h1></div>
        </div>
        <span className={'rounded-full border px-3 py-1.5 text-[11px] ' + (aiConfigured === true ? 'border-emerald-400/15 bg-emerald-400/5 text-emerald-300' : 'border-amber-400/20 bg-amber-400/5 text-amber-200')}>{aiConfigured === null ? 'Checking AI…' : aiConfigured ? '● AI connected' : '● AI setup needed'}</span>
      </header>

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
            <div className="grid gap-2 sm:grid-cols-2">{ideas.assistant.map(s => <button key={s} onClick={() => send(s)} className="rounded-xl border border-white/[.08] bg-white/[.025] p-3 text-left text-xs text-slate-300 transition hover:border-violet-400/30 hover:bg-violet-500/[.06]">{s}<span className="float-right text-violet-300">↗</span></button>)}</div>
          </section>
        </> : <section className="mx-auto max-w-3xl space-y-5">
          <div className="mb-7 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-3"><img src={current.image} alt="" className="h-14 w-16 rounded-xl object-cover" /><div><p className="text-sm font-bold">{current.title}</p><p className="text-xs text-slate-400">{current.subtitle}</p></div></div>
          {messages.map((m, i) => <div key={i} className={'flex gap-3 ' + (m.role === 'user' ? 'justify-end' : '')}>{m.role === 'assistant' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500"><Sparkles size={16} /></span>}<div className={'max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-7 ' + (m.role === 'user' ? 'bg-violet-600 text-white' : 'border border-white/10 bg-white/[.04] text-slate-200')}>{m.content}</div></div>)}
          {busy && <p className="text-sm text-slate-400">Skilvra is thinking…</p>}
        </section>}

        {notice && <div role="status" className="mx-auto mt-5 max-w-3xl rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">{notice}</div>}

        {active === 'data' && <div className="mx-auto mt-7 max-w-3xl rounded-2xl border border-emerald-300/15 bg-emerald-400/[.04] p-4"><div className="flex items-center gap-3"><FileSpreadsheet className="text-emerald-300" /><div className="flex-1"><p className="text-sm font-semibold">Add a data file</p><p className="text-xs text-slate-500">CSV, JSON, TXT or Markdown · 200 KB max</p></div><button onClick={() => fileRef.current?.click()} className="rounded-lg border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-xs font-bold text-emerald-200">Choose file</button><input ref={fileRef} type="file" accept=".csv,.json,.txt,.md,text/*" className="hidden" onChange={e => void pickFile(e.target.files?.[0])} /></div>{fileName && <p className="mt-3 text-xs text-emerald-300">Attached: {fileName}</p>}</div>}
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

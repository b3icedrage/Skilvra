import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronRight, ExternalLink, Globe2, LayoutDashboard, Plus, Rocket, Sparkles, Workflow, X } from 'lucide-react';

type Area = 'desk' | 'bookings' | 'sites' | 'automation';
type Task = { id: string; title: string; done: boolean; project: string; createdAt: number };
type Booking = { id: string; service: string; duration: string; price: string; availability: string; active: boolean };
type Site = { name: string; headline: string; description: string; accent: string };
type Flow = { id: string; name: string; trigger: string; action: string; enabled: boolean; runs: number };
const STORAGE_KEY = 'skilvra-workspace-suite-v1';
const initialSite: Site = { name: 'My new website', headline: 'Make your next idea happen.', description: 'A clear, confident introduction to what you do and how you help.', accent: '#8b5cf6' };

function readSaved<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}

export function WorkspaceSuite() {
  const [area, setArea] = useState<Area>('desk');
  const [tasks, setTasks] = useState<Task[]>(() => readSaved(STORAGE_KEY + ':tasks', []));
  const [bookings, setBookings] = useState<Booking[]>(() => readSaved(STORAGE_KEY + ':bookings', []));
  const [site, setSite] = useState<Site>(() => readSaved(STORAGE_KEY + ':site', initialSite));
  const [flows, setFlows] = useState<Flow[]>(() => readSaved(STORAGE_KEY + ':flows', []));
  const [taskTitle, setTaskTitle] = useState('');
  const [projectName, setProjectName] = useState('Personal');
  const [bookingService, setBookingService] = useState('');
  const [bookingPrice, setBookingPrice] = useState('');
  const [bookingDuration, setBookingDuration] = useState('60 minutes');
  const [flowName, setFlowName] = useState('');
  const [flowTrigger, setFlowTrigger] = useState('When a new enquiry arrives');
  const [flowAction, setFlowAction] = useState('Create a follow-up task');
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');

  useEffect(() => { localStorage.setItem(STORAGE_KEY + ':tasks', JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => { localStorage.setItem(STORAGE_KEY + ':bookings', JSON.stringify(bookings)); }, [bookings]);
  useEffect(() => { localStorage.setItem(STORAGE_KEY + ':site', JSON.stringify(site)); }, [site]);
  useEffect(() => { localStorage.setItem(STORAGE_KEY + ':flows', JSON.stringify(flows)); }, [flows]);

  const completed = tasks.filter(task => task.done).length;
  const visibleTasks = useMemo(() => tasks.filter(task => filter === 'all' || (filter === 'open' ? !task.done : task.done)), [tasks, filter]);

  function addTask() {
    if (!taskTitle.trim()) return;
    setTasks(items => [{ id: crypto.randomUUID(), title: taskTitle.trim(), done: false, project: projectName.trim() || 'Personal', createdAt: Date.now() }, ...items]);
    setTaskTitle('');
    setMessage('Task saved on this device.');
  }
  function addBooking() {
    if (!bookingService.trim()) return;
    setBookings(items => [{ id: crypto.randomUUID(), service: bookingService.trim(), duration: bookingDuration, price: bookingPrice.trim(), availability: 'Set availability', active: true }, ...items]);
    setBookingService(''); setBookingPrice('');
    setMessage('Booking service saved as a draft.');
  }
  function addFlow() {
    if (!flowName.trim()) return;
    setFlows(items => [{ id: crypto.randomUUID(), name: flowName.trim(), trigger: flowTrigger, action: flowAction, enabled: false, runs: 0 }, ...items]);
    setFlowName('');
    setMessage('Workflow draft created. Connect an integration before enabling real actions.');
  }
  function exportSite() {
    const safe = (value: string) => value.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
    const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + safe(site.name) + '</title><style>*{box-sizing:border-box}body{margin:0;background:#0b0815;color:#fff;font:16px system-ui;display:grid;min-height:100vh;place-items:center}.card{max-width:760px;padding:64px 28px;text-align:center}.tag{color:' + site.accent + ';font-weight:700;letter-spacing:.15em;text-transform:uppercase;font-size:12px}h1{font-size:clamp(38px,8vw,72px);line-height:1.04;margin:22px 0}p{color:#c4bfd3;line-height:1.8}.cta{display:inline-block;margin-top:24px;padding:14px 22px;border-radius:14px;background:' + site.accent + ';color:white;text-decoration:none;font-weight:700}</style><main class="card"><div class="tag">' + safe(site.name) + '</div><h1>' + safe(site.headline) + '</h1><p>' + safe(site.description) + '</p><a class="cta" href="mailto:hello@example.com">Get in touch</a></main></html>';
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'skilvra-site-draft.html'; anchor.click(); URL.revokeObjectURL(url);
    setMessage('Website draft exported. Add your own contact details before publishing.');
  }

  const nav: { id: Area; label: string; icon: typeof LayoutDashboard; hint: string }[] = [
    { id: 'desk', label: 'Desk', icon: LayoutDashboard, hint: 'Projects and tasks' },
    { id: 'bookings', label: 'Bookings', icon: CalendarDays, hint: 'Services and appointments' },
    { id: 'sites', label: 'Sites', icon: Globe2, hint: 'Build a landing page' },
    { id: 'automation', label: 'Automation', icon: Workflow, hint: 'Workflow drafts' },
  ];

  return <section className="mt-12 rounded-[28px] border border-violet-300/15 bg-[#100c1e] p-4 shadow-2xl shadow-violet-950/20 sm:p-6">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">Your productivity suite</p><h2 className="mt-1 text-2xl font-extrabold">Make things happen.</h2><p className="mt-1 text-sm text-slate-400">A practical home for your projects, services, website drafts and workflows.</p></div>
      <span className="rounded-full border border-emerald-300/20 bg-emerald-300/[.06] px-3 py-1.5 text-[10px] font-semibold text-emerald-200">Saved on this device</span>
    </div>
    <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {nav.map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => { setArea(item.id); setMessage(''); }} className={'flex items-center gap-2 rounded-xl border p-3 text-left transition ' + (area === item.id ? 'border-violet-300/30 bg-violet-500/15 text-violet-100' : 'border-white/[.07] bg-white/[.025] text-slate-400 hover:bg-white/[.06]')}><Icon size={17}/><span><span className="block text-xs font-bold">{item.label}</span><span className="hidden text-[10px] opacity-70 sm:block">{item.hint}</span></span></button>; })}
    </div>
    {message && <div role="status" className="mb-4 flex items-center justify-between rounded-xl border border-emerald-300/15 bg-emerald-300/[.05] px-3 py-2 text-xs text-emerald-200">{message}<button onClick={() => setMessage('')} aria-label="Dismiss"><X size={14}/></button></div>}

    {area === 'desk' && <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4">
        <div className="mb-4 flex items-center justify-between"><div><h3 className="font-bold">My tasks</h3><p className="text-xs text-slate-500">{completed} completed · {tasks.length - completed} remaining</p></div><div className="flex gap-1">{['all','open','done'].map(value => <button key={value} onClick={() => setFilter(value)} className={'rounded-lg px-2 py-1 text-[10px] capitalize ' + (filter === value ? 'bg-violet-500/20 text-violet-200' : 'text-slate-500')}>{value}</button>)}</div></div>
        <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_130px_auto]"><input value={taskTitle} onChange={e => setTaskTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addTask(); }} placeholder="Add a task…" className="min-w-0 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-violet-400/40"/><input value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="Project" className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-violet-400/40"/><button onClick={addTask} disabled={!taskTitle.trim()} className="flex items-center justify-center gap-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold disabled:opacity-40"><Plus size={15}/> Add</button></div>
        <div className="space-y-2">{visibleTasks.length ? visibleTasks.map(task => <div key={task.id} className="flex items-center gap-3 rounded-xl border border-white/[.06] bg-black/10 p-3"><button onClick={() => setTasks(items => items.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} className={'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ' + (task.done ? 'border-emerald-300 bg-emerald-400 text-[#101018]' : 'border-white/20')} aria-label={task.done ? 'Mark task incomplete' : 'Complete task'}>{task.done && <Check size={13}/>}</button><div className="min-w-0 flex-1"><p className={'truncate text-sm ' + (task.done ? 'text-slate-500 line-through' : 'text-slate-200')}>{task.title}</p><p className="text-[10px] text-slate-500">{task.project}</p></div><button onClick={() => setTasks(items => items.filter(item => item.id !== task.id))} className="text-slate-600 hover:text-red-300" aria-label="Delete task"><X size={15}/></button></div>) : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">No tasks here yet. Add your first task above.</p>}</div>
      </div>
      <aside className="rounded-2xl border border-violet-300/15 bg-violet-500/[.06] p-4"><p className="text-xs font-bold text-violet-200">Workspace overview</p><p className="mt-4 text-3xl font-extrabold">{tasks.length}</p><p className="text-xs text-slate-400">Tasks created</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: (tasks.length ? completed / tasks.length * 100 : 0) + '%' }}/></div><p className="mt-2 text-[10px] text-slate-500">{tasks.length ? Math.round(completed / tasks.length * 100) : 0}% complete</p><p className="mt-5 text-xs leading-5 text-slate-400">Your task list is stored in this browser on this device. Sign-in sync across devices is not connected for these workspace items yet.</p></aside>
    </div>}

    {area === 'bookings' && <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><h3 className="font-bold">Create a service</h3><p className="mb-4 mt-1 text-xs text-slate-500">Set up the services you want customers to book.</p><label className="mb-1 block text-xs text-slate-400">Service name</label><input value={bookingService} onChange={e => setBookingService(e.target.value)} placeholder="e.g. 1:1 consultation" className="mb-3 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none"/><div className="grid grid-cols-2 gap-2"><div><label className="mb-1 block text-xs text-slate-400">Duration</label><select value={bookingDuration} onChange={e => setBookingDuration(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#171326] px-3 py-2.5 text-xs"><option>30 minutes</option><option>60 minutes</option><option>90 minutes</option><option>Half day</option><option>Full day</option></select></div><div><label className="mb-1 block text-xs text-slate-400">Price (optional)</label><input value={bookingPrice} onChange={e => setBookingPrice(e.target.value)} placeholder="e.g. $25" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-xs outline-none"/></div></div><button onClick={addBooking} disabled={!bookingService.trim()} className="mt-4 flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold disabled:opacity-40"><Plus size={15}/> Save service</button></div>
      <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><h3 className="font-bold">Your services</h3><p className="mb-3 mt-1 text-xs text-slate-500">{bookings.length} service drafts</p>{bookings.length ? <div className="space-y-2">{bookings.map(item => <div key={item.id} className="flex items-center gap-3 rounded-xl border border-white/[.06] p-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-200"><CalendarDays size={17}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.service}</p><p className="text-[10px] text-slate-500">{item.duration} · {item.price || 'Price not set'}</p></div><button onClick={() => setBookings(items => items.filter(entry => entry.id !== item.id))} aria-label="Delete service" className="text-slate-600 hover:text-red-300"><X size={15}/></button></div>)}</div> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">Your service drafts will appear here.</p>}<p className="mt-4 text-[10px] leading-5 text-amber-200/80">Draft manager only: public booking pages, live availability, customer reminders and payment collection still need a connected booking and notification service.</p></div>
    </div>}

    {area === 'sites' && <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><div><h3 className="font-bold">Landing page builder</h3><p className="mt-1 text-xs text-slate-500">Edit your content and preview the page instantly.</p></div><label className="block text-xs text-slate-400">Site name</label><input value={site.name} onChange={e => setSite(value => ({ ...value, name: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none"/><label className="block text-xs text-slate-400">Main headline</label><textarea rows={2} value={site.headline} onChange={e => setSite(value => ({ ...value, headline: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none"/><label className="block text-xs text-slate-400">Description</label><textarea rows={3} value={site.description} onChange={e => setSite(value => ({ ...value, description: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none"/><label className="block text-xs text-slate-400">Brand colour</label><input type="color" value={site.accent} onChange={e => setSite(value => ({ ...value, accent: e.target.value }))} className="h-10 w-16 cursor-pointer rounded-lg border-0 bg-transparent"/><button onClick={exportSite} className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold"><Rocket size={15}/> Export HTML draft</button></div>
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0815]"><div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3"><i className="h-2 w-2 rounded-full bg-red-400"/><i className="h-2 w-2 rounded-full bg-amber-300"/><i className="h-2 w-2 rounded-full bg-emerald-400"/><span className="ml-2 text-[10px] text-slate-500">Live preview · {site.name}</span></div><div className="flex min-h-[330px] flex-col items-center justify-center px-6 py-10 text-center"><p className="text-[10px] font-bold uppercase tracking-[.2em]" style={{ color: site.accent }}>{site.name}</p><h3 className="mt-5 max-w-md text-3xl font-extrabold leading-tight">{site.headline}</h3><p className="mt-4 max-w-sm text-sm leading-7 text-slate-400">{site.description}</p><span className="mt-7 rounded-xl px-5 py-3 text-xs font-bold text-white" style={{ backgroundColor: site.accent }}>Get in touch <ChevronRight className="ml-1 inline" size={14}/></span></div><p className="border-t border-white/10 px-4 py-3 text-[10px] text-slate-500">Preview only. Export creates a standalone HTML file; hosting and custom domains are not connected.</p></div>
    </div>}

    {area === 'automation' && <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><div className="mb-4 flex items-center gap-2"><Workflow className="text-cyan-300"/><div><h3 className="font-bold">Workflow builder</h3><p className="text-xs text-slate-500">Create repeatable workflow blueprints.</p></div></div><label className="mb-1 block text-xs text-slate-400">Workflow name</label><input value={flowName} onChange={e => setFlowName(e.target.value)} placeholder="e.g. New customer follow-up" className="mb-3 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none"/><label className="mb-1 block text-xs text-slate-400">Trigger</label><select value={flowTrigger} onChange={e => setFlowTrigger(e.target.value)} className="mb-3 w-full rounded-xl border border-white/10 bg-[#171326] px-3 py-2.5 text-xs"><option>When a new enquiry arrives</option><option>When a booking is confirmed</option><option>Every Monday morning</option><option>When a task is overdue</option></select><label className="mb-1 block text-xs text-slate-400">Action</label><select value={flowAction} onChange={e => setFlowAction(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#171326] px-3 py-2.5 text-xs"><option>Create a follow-up task</option><option>Prepare a reminder message</option><option>Generate a weekly summary</option><option>Notify the workspace owner</option></select><button onClick={addFlow} disabled={!flowName.trim()} className="mt-4 flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-bold disabled:opacity-40"><Plus size={15}/> Save workflow</button></div>
      <div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><h3 className="font-bold">Workflow library</h3><p className="mb-3 mt-1 text-xs text-slate-500">Enable a draft to simulate a run locally.</p>{flows.length ? <div className="space-y-2">{flows.map(flow => <div key={flow.id} className="rounded-xl border border-white/[.06] p-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{flow.name}</p><button onClick={() => setFlows(items => items.map(item => item.id === flow.id ? { ...item, enabled: !item.enabled } : item))} className={'rounded-lg px-2 py-1 text-[10px] font-bold ' + (flow.enabled ? 'bg-emerald-400/10 text-emerald-200' : 'bg-white/10 text-slate-400')}>{flow.enabled ? 'Enabled' : 'Draft'}</button></div><p className="mt-2 text-[10px] text-slate-500">When: {flow.trigger}</p><p className="text-[10px] text-slate-500">Then: {flow.action}</p><div className="mt-3 flex items-center justify-between"><span className="text-[10px] text-slate-600">{flow.runs} local simulations</span><button disabled={!flow.enabled} onClick={() => { setFlows(items => items.map(item => item.id === flow.id ? { ...item, runs: item.runs + 1 } : item)); setMessage('Simulation recorded locally. No external service was triggered.'); }} className="rounded-lg border border-cyan-300/20 px-3 py-1.5 text-[10px] font-bold text-cyan-200 disabled:opacity-30">Simulate run</button></div></div>)}</div> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">No workflow drafts yet.</p>}<p className="mt-4 text-[10px] leading-5 text-amber-200/80">Simulation only. Live triggers, integrations, background jobs and delivery logs need secure server-side connectors.</p></div>
    </div>}
  </section>;
}

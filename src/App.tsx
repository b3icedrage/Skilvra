import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Check, ChevronDown, CircleHelp,
  Clock3, ExternalLink, Globe2, LayoutDashboard, LifeBuoy, Link2, LockKeyhole,
  Menu, Plus, Radar, Search, Settings2, ShieldCheck, Sparkles, TrendingUp,
  X, Zap
} from 'lucide-react';

type Site = { id: string; url: string; label: string; createdAt: number };
const STORAGE_KEY = 'skilvra.sites.v1';

function normalizeUrl(value: string) {
  const raw = value.trim();
  if (!raw) throw new Error('Enter a website address.');
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const parsed = new URL(withProtocol);
  if (!parsed.hostname.includes('.')) throw new Error('Enter a valid domain, such as example.com.');
  return parsed.origin;
}

export default function App() {
  const [sites, setSites] = useState<Site[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setSites(JSON.parse(saved) as Site[]);
    } catch { /* ignore invalid local preview data */ }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sites));
  }, [sites]);

  const hostCount = useMemo(() => sites.length, [sites]);

  function addSite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const normalized = normalizeUrl(url);
      if (sites.some((site) => site.url === normalized)) {
        setError('That website is already in your workspace.');
        return;
      }
      setSites((current) => [...current, {
        id: crypto.randomUUID(),
        url: normalized,
        label: label.trim() || new URL(normalized).hostname,
        createdAt: Date.now()
      }]);
      setUrl('');
      setLabel('');
      setShowAdd(false);
      setNotice('Website added to your workspace. Website saved. Run a check to see its current status.');
      window.setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please check the website address.');
    }
  }

  function removeSite(id: string) {
    setSites((current) => current.filter((site) => site.id !== id));
  }

  return (
    <div className="skilvra-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" aria-label="SKILVRA home">
          <span className="brand-mark"><Radar size={22} strokeWidth={2.2} /></span>
          <span>SKILVRA<span className="brand-dot">.</span><small>Website reliability</small></span>
        </a>
        <div className="workspace-switch"><span className="workspace-avatar">W</span><span><b>Workspace</b><small>Personal account</small></span><ChevronDown size={16}/></div>
        <p className="nav-label">WORKSPACE</p>
        <nav className="main-nav">
          <a className="nav-link active" href="#overview"><LayoutDashboard size={18}/> Overview</a>
          <a className="nav-link" href="#websites" onClick={() => setMobileNav(false)}><Globe2 size={18}/> Websites <span className="nav-count">{hostCount}</span></a>
          <a className="nav-link" href="#insights"><Sparkles size={18}/> AI insights <span className="nav-soon">SOON</span></a>
          <a className="nav-link" href="#reports"><TrendingUp size={18}/> Reports</a>
          <a className="nav-link" href="#alerts"><Bell size={18}/> Alerts</a>
        </nav>
        <p className="nav-label nav-label-spaced">PREFERENCES</p>
        <nav className="main-nav">
          <a className="nav-link" href="#settings"><Settings2 size={18}/> Settings</a>
          <a className="nav-link" href="#help"><LifeBuoy size={18}/> Help centre</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="upgrade-card"><span className="upgrade-icon"><Zap size={17}/></span><b>Stay ahead of downtime</b><p>Get proactive alerts and clear insights as soon as monitoring is activated.</p><a href="#plans">Explore plans <ArrowUpRight size={14}/></a></div>
          <div className="profile-row"><span className="profile-avatar">O</span><span><b>Workspace owner</b><small>Free preview</small></span><MoreDots/></div>
        </div>
      </aside>

      {mobileNav && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <main className="main-area" id="overview">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle menu"><Menu size={20}/></button>
          <div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div>
          <div className="topbar-actions"><span className="preview-pill"><span/> Preview environment</span><button className="icon-button" aria-label="Help"><CircleHelp size={19}/></button><button className="icon-button notification-button" aria-label="Notifications"><Bell size={19}/><i/></button><span className="top-avatar">O</span></div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-line"/> YOUR DIGITAL COMMAND CENTRE</div><h1>Good to see you<span className="heading-period">.</span></h1><p className="subheading">A clearer view of your websites starts here.</p></div>
            <button className="button button-primary" onClick={() => setShowAdd(true)}><Plus size={18}/> Add website</button>
          </section>

          <section className="hero-panel">
            <div className="hero-copy"><span className="hero-kicker"><ShieldCheck size={14}/> DIGITAL RELIABILITY, REIMAGINED</span><h2>Know when your<br/><em>online world</em> needs you.</h2><p>Bring your websites into one calm, intelligent workspace. SKILVRA is being set up to watch over your digital presence and help you act before small issues become big problems.</p><button className="button button-light" onClick={() => setShowAdd(true)}>Connect your first website <ArrowUpRight size={16}/></button></div>
            <div className="hero-visual" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-core"><Radar size={43}/></div><div className="float-chip chip-top"><span className="chip-dot cyan"/> Reliability intelligence</div><div className="float-chip chip-bottom"><Activity size={14}/> One view. More control.</div><div className="visual-spark spark-one">✦</div><div className="visual-spark spark-two">✧</div></div>
          </section>

          <section className="metrics-grid" aria-label="Workspace summary">
            <Metric icon={<Globe2 size={18}/>} label="Websites added" value={String(hostCount)} note="In this workspace" tone="blue"/>
            <Metric icon={<Activity size={18}/>} label="Monitoring status" value="Awaiting first check" note="Add a website to begin" tone="amber"/>
            <Metric icon={<Bell size={18}/>} label="Alerts sent" value="—" note="Available after activation" tone="violet"/>
            <Metric icon={<Clock3 size={18}/>} label="Last check" value="—" note="No checks run yet" tone="green"/>
          </section>

          <section className="content-grid">
            <div className="panel websites-panel" id="websites">
              <div className="panel-heading"><div><h3>Your websites</h3><p>Manage the sites you want SKILVRA to look after.</p></div><button className="button button-outline button-small" onClick={() => setShowAdd(true)}><Plus size={15}/> Add site</button></div>
              {sites.length === 0 ? <div className="empty-state"><div className="empty-icon"><Globe2 size={25}/></div><h4>Your workspace is ready</h4><p>Add a website to create your monitoring list. Live checks will be enabled once we connect the monitoring engine.</p><button className="button button-primary" onClick={() => setShowAdd(true)}><Plus size={17}/> Add your first website</button></div> : <div className="site-list">{sites.map((site) => <div className="site-row" key={site.id}><span className="site-favicon"><Globe2 size={18}/></span><span className="site-info"><b>{site.label}</b><small>{site.url}</small></span><span className="status-tag status-pending"><span/> Setup pending</span><button className="icon-button remove-button" onClick={() => removeSite(site.id)} aria-label={`Remove ${site.label}`}><X size={17}/></button></div>)}</div>}
            </div>
            <div className="right-column">
              <div className="panel setup-panel"><div className="panel-heading"><div><h3>Getting started</h3><p>Your launch checklist</p></div><span className="progress-count">1 / 4</span></div><div className="progress-track"><span/></div><div className="checklist"><Checklist done label="Create your SKILVRA workspace"/><Checklist done={hostCount > 0} label="Add your first website"/><Checklist label="Activate automated monitoring"/><Checklist label="Enable AI insights and reports"/></div></div>
              <div className="insight-card" id="insights"><div className="insight-icon"><Sparkles size={18}/></div><div><span className="insight-label">COMING NEXT</span><h3>Intelligence that explains, not overwhelms.</h3><p>AI summaries will turn technical website issues into clear next steps.</p></div><ArrowUpRight className="insight-arrow" size={18}/></div>
            </div>
          </section>

          <footer className="page-footer"><span>© {new Date().getFullYear()} SKILVRA. Built for a more reliable web.</span><span><LockKeyhole size={13}/> Your workspace data stays yours.</span></footer>
        </div>
      </main>

      {notice && <div className="toast"><Check size={17}/>{notice}</div>}
      {showAdd && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowAdd(false); }}><section className="add-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close icon-button" onClick={() => setShowAdd(false)} aria-label="Close"><X size={19}/></button><div className="modal-icon"><Link2 size={22}/></div><span className="eyebrow">EXPAND YOUR WORKSPACE</span><h2 id="modal-title">Add a website</h2><p className="modal-description">Save a website to your SKILVRA workspace. Automated monitoring will be connected in the next build step.</p><form onSubmit={addSite}><label htmlFor="site-url">Website address</label><input id="site-url" autoFocus placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} /><label htmlFor="site-label">Display name <span>(optional)</span></label><input id="site-label" placeholder="My business website" value={label} onChange={(e) => setLabel(e.target.value)} />{error && <p className="form-error">{error}</p>}<button className="button button-primary modal-submit" type="submit"><Plus size={17}/> Add website</button></form><p className="modal-footnote"><LockKeyhole size={13}/> This preview saves website entries in this browser only.</p></section></div>}
    </div>
  );
}

function Metric({ icon, label, value, note, tone }: { icon: React.ReactNode; label: string; value: string; note: string; tone: string }) {
  return <article className="metric-card"><span className={`metric-icon ${tone}`}>{icon}</span><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small></article>;
}
function Checklist({ done = false, label }: { done?: boolean; label: string }) {
  return <div className="check-row"><span className={done ? 'check-circle checked' : 'check-circle'}>{done && <Check size={12}/>}</span><span className={done ? 'check-done' : ''}>{label}</span>{done && <span className="check-status">DONE</span>}</div>;
}
function MoreDots() { return <span className="more-dots">···</span>; }

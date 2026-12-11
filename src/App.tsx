import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, BadgeCheck, BarChart3, BookOpen, Check,
  ChevronDown, CircleDollarSign, Copy, ExternalLink, Globe2, LayoutDashboard,
  Link2, LogOut, Menu, Plus, Search, Share2, ShoppingBag, Sparkles, Store,
  Tag, TrendingUp, Users, Wallet, X, Zap
} from 'lucide-react';
import {
  auth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, signOut, type User
} from './firebase';

type Product = {
  id:string; title:string; description:string; category:string; priceCents:number;
  currency:string; creatorName:string; creatorId:string; promoterRatePercent:number;
  salesCount:number; status?:string;
};
type Order = {
  id:string; productTitle:string; grossCents:number; creatorEarningsCents:number;
  promoterCommissionCents:number; platformFeeCents:number; paymentStatus:string;
  earningStatus?:string; promoterId?:string|null; creatorId:string; paidAt?:any;
};
type Referral = { code:string; productId:string; productTitle:string; clicks:number };
type Mine = { products:Product[]; creatorOrders:Order[]; promoterOrders:Order[]; referrals:Referral[] };
type Currency = { currency:string; label:string; network:string };
const api = async (user:User|null, method:string, body?:Record<string,unknown>, query='') => {
  const headers:Record<string,string>={'Content-Type':'application/json'};
  if(user) headers.Authorization='Bearer '+await user.getIdToken();
  const response=await fetch('/api/marketplace'+query,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>({error:'Unexpected server response.'}));
  if(!response.ok) throw new Error(data.error||'Request failed.');
  return data;
};
const money=(cents:number)=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format((Number(cents)||0)/100);
const categories=['Templates','E-books','Courses','Design','Software','AI tools','Other'];
const blankMine:Mine={products:[],creatorOrders:[],promoterOrders:[],referrals:[]};

export default function App(){
  const [user,setUser]=useState<User|null>(null),[authReady,setAuthReady]=useState(false);
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[register,setRegister]=useState(false);
  const [products,setProducts]=useState<Product[]>([]),[mine,setMine]=useState<Mine>(blankMine);
  const [currencies,setCurrencies]=useState<Currency[]>([]),[payCurrency,setPayCurrency]=useState('usdttrc20');
  const [section,setSection]=useState<'discover'|'dashboard'|'create'|'promote'>('discover');
  const [search,setSearch]=useState(''),[selected,setSelected]=useState<Product|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [authModal,setAuthModal]=useState(false),[mobileNav,setMobileNav]=useState(false);
  const [order,setOrder]=useState<any>(null),[referralUrl,setReferralUrl]=useState(''),[reportReason,setReportReason]=useState(''),[rightsConfirmed,setRightsConfirmed]=useState(false);
  const [form,setForm]=useState({title:'',description:'',category:'Templates',price:'10',promoterRate:'15',deliveryInstructions:''});

  useEffect(()=>onAuthStateChanged(auth,(next)=>{setUser(next);setAuthReady(true)}),[]);
  async function loadProducts(){try{const d=await api(null,'GET');setProducts(d.products||[])}catch(e){setError(e instanceof Error?e.message:'Could not load products.')}}
  async function loadMine(current:User){try{const d=await api(current,'GET',undefined,'?action=mine');setMine(d)}catch(e){setError(e instanceof Error?e.message:'Could not load your workspace.')}}
  useEffect(()=>{loadProducts()},[]);
  useEffect(()=>{if(user)loadMine(user);else setMine(blankMine)},[user]);
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const ref=params.get('ref'), productId=params.get('product'), orderId=params.get('order_id');
    if(ref){localStorage.setItem('skilvra_referral',ref);localStorage.setItem('skilvra_referral_product',productId||'');localStorage.setItem('skilvra_referral_expires',String(Date.now()+30*24*60*60*1000));}
    if(ref&&!sessionStorage.getItem('skilvra_ref_'+ref)){
      api(null,'POST',{action:'track-click',code:ref}).then(()=>sessionStorage.setItem('skilvra_ref_'+ref,'1')).catch(()=>{});
    }
    if(productId){api(null,'GET',undefined,'?action=product&id='+encodeURIComponent(productId)).then(d=>setSelected(d.product)).catch(()=>{});}
    if(params.get('payment')==='success'&&orderId&&user){
      api(user,'GET',undefined,'?action=order&id='+encodeURIComponent(orderId)).then(d=>setOrder(d.order)).catch(e=>setNotice(e.message));
    }
  },[user]);
  useEffect(()=>{if(user)api(user,'GET',undefined,'?action=currencies').then(d=>{const list=d.currencies||[];setCurrencies(list);if(list.length&&!list.some((x:Currency)=>x.currency===payCurrency))setPayCurrency(list.find((x:Currency)=>x.currency.includes('usdt'))?.currency||list[0].currency)}).catch(()=>{})},[user]);

  const filtered=useMemo(()=>products.filter(p=>[p.title,p.description,p.category,p.creatorName].join(' ').toLowerCase().includes(search.toLowerCase())),[products,search]);
  const paidCreator=mine.creatorOrders.filter(o=>o.paymentStatus==='paid');
  const paidPromoter=mine.promoterOrders.filter(o=>o.paymentStatus==='paid');
  const promoterRate=Math.max(0,Math.min(50,Number(form.promoterRate)||0));
  const creatorRate=85-promoterRate;
  const creatorTotal=paidCreator.reduce((sum,o)=>sum+Number(o.creatorEarningsCents||0),0);
  const promoterTotal=paidPromoter.reduce((sum,o)=>sum+Number(o.promoterCommissionCents||0),0);

  async function submitAuth(e:FormEvent){
    e.preventDefault();setBusy(true);setError('');
    try{
      if(register){const credential=await createUserWithEmailAndPassword(auth,email.trim(),password);await sendEmailVerification(credential.user);await signOut(auth);setNotice('Account created. Verify your email, then sign in.');setRegister(false)}
      else {await signInWithEmailAndPassword(auth,email.trim(),password);setAuthModal(false)}
    }catch(e){setError(e instanceof Error?e.message:'Authentication failed.')}finally{setBusy(false)}
  }
  async function createProduct(e:FormEvent){
    e.preventDefault();if(!user)return setAuthModal(true);setBusy(true);setError('');setNotice('');
    try{
      const data=await api(user,'POST',{action:'create-product',title:form.title,description:form.description,category:form.category,priceCents:Math.round(Number(form.price)*100),promoterRatePercent:Number(form.promoterRate),deliveryInstructions:form.deliveryInstructions,rightsConfirmed});
      setNotice(data.message||'Product published.');setForm({title:'',description:'',category:'Templates',price:'10',promoterRate:'15',deliveryInstructions:''});setRightsConfirmed(false);await Promise.all([loadProducts(),loadMine(user)]);setSelected(data.product);setSection('discover');
    }catch(e){setError(e instanceof Error?e.message:'Could not publish product.')}finally{setBusy(false)}
  }
  async function promoteProduct(product:Product){
    if(!user)return setAuthModal(true);setBusy(true);setError('');
    try{const d=await api(user,'POST',{action:'create-referral',productId:product.id});setReferralUrl(d.url);setSection('promote');await loadMine(user);setNotice('Your tracked referral link is ready.')}catch(e){setError(e instanceof Error?e.message:'Could not create referral link.')}finally{setBusy(false)}
  }
  async function checkout(product:Product){
    if(!user)return setAuthModal(true);if(!currencies.length){setError('Crypto checkout currencies are not available. Check NOWPayments sandbox configuration.');return}
    setBusy(true);setError('');
    try{
      const queryRef=new URLSearchParams(window.location.search).get('ref')||'';
      const savedRef=localStorage.getItem('skilvra_referral')||'';
      const savedProduct=localStorage.getItem('skilvra_referral_product')||'';
      const savedExpiry=Number(localStorage.getItem('skilvra_referral_expires')||0);
      const ref=queryRef||(savedProduct===product.id&&savedExpiry>Date.now()?savedRef:'');
      const d=await api(user,'POST',{action:'checkout',productId:product.id,referralCode:ref,payCurrency});
      window.location.assign(d.checkoutUrl);
    }catch(e){setError(e instanceof Error?e.message:'Could not start checkout.')}finally{setBusy(false)}
  }
  async function copy(text:string){try{await navigator.clipboard.writeText(text);setNotice('Copied to clipboard.')}catch{setNotice(text)}}
  const nav=[{id:'discover',label:'Marketplace',icon:Store},{id:'dashboard',label:'My earnings',icon:BarChart3},{id:'create',label:'Sell a product',icon:Plus},{id:'promote',label:'Promote products',icon:Share2}] as const;

  if(!authReady)return <div className="loading-screen"><div className="brand-mark"><Zap/></div><p>Loading SKILVRA…</p></div>;
  if(!user)return <div className="app-shell">
    <header className="top-nav"><a className="logo" href="#"><span className="brand-mark"><Zap size={19}/></span>SKILVRA</a><nav><a href="#how">How it works</a><a href="#market">Marketplace</a></nav><button className="btn btn-primary" onClick={()=>setAuthModal(true)}>Join SKILVRA <ArrowRight size={16}/></button></header>
    <main className="landing">
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span/> GLOBAL CREATOR & AFFILIATE MARKETPLACE</div><h1>Create something.<br/><em>Earn from it.</em></h1><p>Sell your digital products. Promote products you believe in. Build income from the value you share.</p><div className="hero-actions"><button className="btn btn-primary" onClick={()=>setAuthModal(true)}>Start earning <ArrowRight size={17}/></button><a className="btn btn-ghost" href="#how">See how it works</a></div><div className="hero-note"><Globe2 size={15}/> Built for creators and promoters worldwide</div></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-card card-top"><span className="mini-icon mint"><ShoppingBag size={18}/></span><div><b>Creator sale</b><small>Digital template</small></div><strong>+$42.00</strong></div><div className="hero-card card-main"><div className="art-glow"><Sparkles size={42}/></div><span className="art-label">YOUR IDEAS HAVE VALUE</span><h3>Make it.<br/>Share it.<br/><em>Earn from it.</em></h3><div className="art-footer"><span>Creator economy</span><span>SKILVRA / 01</span></div></div><div className="hero-card card-bottom"><span className="mini-icon violet"><Link2 size={18}/></span><div><b>Referral sale</b><small>Commission earned</small></div><strong>+$8.50</strong></div></div></section>
      <section className="how-section" id="how"><div className="section-heading"><span className="eyebrow">ONE PLATFORM. TWO WAYS TO EARN.</span><h2>Turn what you create <em>and share</em><br/>into opportunity.</h2></div><div className="how-grid"><article><div className="how-icon"><Store/></div><span>01 / CREATE</span><h3>Sell your products</h3><p>Publish templates, e-books, courses, design assets, software and useful digital resources.</p></article><article><div className="how-icon"><Share2/></div><span>02 / PROMOTE</span><h3>Earn by sharing</h3><p>Get tracked referral links for products you like. Earn a commission when a referred sale is confirmed.</p></article><article><div className="how-icon"><TrendingUp/></div><span>03 / GROW</span><h3>Build your business</h3><p>Track sales, referrals and earnings in one dashboard. Grow your catalog and audience over time.</p></article></div></section>
      <section className="landing-market" id="market"><div><span className="eyebrow">DISCOVER DIGITAL VALUE</span><h2>Find your next <em>favorite thing.</em></h2></div><button className="btn btn-ghost" onClick={()=>setAuthModal(true)}>Explore marketplace <ArrowRight size={16}/></button></section>
    </main>
    <footer className="footer"><span className="logo"><span className="brand-mark"><Zap size={16}/></span>SKILVRA</span><span>Create. Promote. Earn.</span><small>© {new Date().getFullYear()} SKILVRA</small></footer>
    {authModal&&<AuthDialog email={email} setEmail={setEmail} password={password} setPassword={setPassword} register={register} setRegister={setRegister} busy={busy} error={error} notice={notice} onSubmit={submitAuth} onClose={()=>{setAuthModal(false);setError('')}}/>}
  </div>;

  return <div className="app-shell">
    <header className="top-nav"><a className="logo" href="#"><span className="brand-mark"><Zap size={19}/></span>SKILVRA</a><nav>{nav.map(n=><button key={n.id} className={section===n.id?'nav-active':''} onClick={()=>setSection(n.id)}>{n.label}</button>)}</nav><div className="user-area"><span className="user-email">{user.email}</span><button className="icon-btn" title="Sign out" onClick={()=>signOut(auth)}><LogOut size={17}/></button></div><button className="icon-btn mobile-nav-toggle" onClick={()=>setMobileNav(!mobileNav)}><Menu/></button></header>
    {mobileNav&&<div className="mobile-nav">{nav.map(n=><button key={n.id} onClick={()=>{setSection(n.id);setMobileNav(false)}}>{n.label}</button>)}</div>}
    <main className="workspace">
      {error&&<div className="alert alert-error"><span>{error}</span><button onClick={()=>setError('')}><X size={15}/></button></div>}
      {notice&&<div className="alert alert-success"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={15}/></button></div>}
      {order&&<section className="order-success"><div className="success-check"><Check/></div><div><span className="eyebrow">PAYMENT CONFIRMED</span><h2>Your product is ready.</h2><p>{order.productTitle}</p><div className="delivery-box">{order.deliveryInstructions}</div>{!order.disputeStatus&&<div className="report-order"><textarea value={reportReason} onChange={e=>setReportReason(e.target.value)} placeholder="If the download is wrong or missing, describe the issue here."/><button className="small-action" disabled={busy||reportReason.trim().length<15} onClick={async()=>{try{await api(user,'POST',{action:'report-order',orderId:new URLSearchParams(window.location.search).get('order_id'),reason:reportReason});setOrder({...order,disputeStatus:'open'});setNotice('Your report has been recorded. Seller earnings are on hold while it is reviewed.')}catch(e){setError(e instanceof Error?e.message:'Could not submit report.')}}}>Report a problem</button></div>}</div><button className="icon-btn" onClick={()=>setOrder(null)}><X/></button></section>}
      {section==='discover'&&<><div className="page-heading"><div><span className="eyebrow">THE SKILVRA MARKETPLACE</span><h1>Discover <em>digital products.</em></h1><p>Find useful resources from independent creators around the world.</p></div><button className="btn btn-primary" onClick={()=>setSection('create')}><Plus size={16}/> Sell a product</button></div><div className="market-toolbar"><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products, creators or categories"/></div><span className="results-count">{filtered.length} products</span></div>
        {selected&&<section className="product-detail"><button className="detail-close" onClick={()=>{setSelected(null);window.history.replaceState({},'',window.location.pathname)}}><X size={17}/></button><span className="product-category">{selected.category}</span><h2>{selected.title}</h2><p>{selected.description}</p><div className="detail-meta"><span>By {selected.creatorName} · Promoter commission {selected.promoterRatePercent}%</span><b>{money(selected.priceCents)}</b></div><div className="checkout-row"><select value={payCurrency} onChange={e=>setPayCurrency(e.target.value)} disabled={!currencies.length}><option value="">Choose crypto</option>{currencies.map(c=><option key={c.currency} value={c.currency}>{c.label} · {c.network}</option>)}</select><button className="btn btn-primary" disabled={busy||!currencies.length} onClick={()=>checkout(selected)}>Buy with crypto <ArrowRight size={16}/></button><button className="btn btn-ghost" onClick={()=>promoteProduct(selected)}><Share2 size={16}/> Promote</button></div><small className="fine-print">Crypto checkout is currently in the configured NOWPayments environment. Earnings are recorded after verified payment; seller payouts are not yet enabled.</small></section>}
        <div className="product-grid">{filtered.map(p=><article className="product-card" key={p.id}><button className="product-cover" onClick={()=>setSelected(p)}><span className="cover-orb"/><span className="cover-icon">{p.category==='E-books'?<BookOpen/>:p.category==='Software'?<Zap/>:p.category==='AI tools'?<Sparkles/>:<ShoppingBag/>}</span><span className="cover-category">{p.category}</span></button><div className="product-info"><button className="product-title" onClick={()=>setSelected(p)}>{p.title}</button><p>{p.description}</p><div className="product-by"><span>By {p.creatorName}</span><span>{p.salesCount} sales</span></div><div className="product-bottom"><strong>{money(p.priceCents)}</strong><button className="small-action" onClick={()=>promoteProduct(p)}><Link2 size={14}/> Get link</button></div></div></article>)}</div>
        {filtered.length===0&&<div className="empty-state"><ShoppingBag size={30}/><h3>No products found yet</h3><p>Be the first to publish something useful.</p><button className="btn btn-primary" onClick={()=>setSection('create')}>Create a product</button></div>}
      </>}
      {section==='create'&&<><div className="page-heading"><div><span className="eyebrow">YOUR DIGITAL STORE</span><h1>Publish a <em>product.</em></h1><p>Set a price, choose a promoter commission and tell buyers how to access it.</p></div></div><form className="form-panel" onSubmit={createProduct}><div className="form-section-title"><span>01</span><div><b>Product details</b><small>Make it clear what the buyer receives.</small></div></div><label>Product title<input required minLength={3} maxLength={90} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Ultimate Notion Creator Toolkit"/></label><label>Description<textarea required minLength={20} maxLength={1200} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Explain what is included and who it helps."/></label><div className="form-two"><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Price (USD)<input required type="number" min="1" max="50000" step="0.01" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></label></div><div className="form-section-title"><span>02</span><div><b>Promoter commission</b><small>Reward people who bring you customers.</small></div></div><label>Promoter commission (%)<input type="number" min="0" max="50" value={form.promoterRate} onChange={e=>setForm({...form,promoterRate:e.target.value})}/></label><div className="split-preview"><div><small>Example on a $20 sale with a {promoterRate}% promoter commission</small><div className="split-bars"><span style={{width:creatorRate+'%'}}/><span style={{width:promoterRate+'%'}}/><span style={{width:'15%'}}/></div><div className="split-legend"><span>Creator {creatorRate}%</span><span>Promoter {promoterRate}%</span><span>SKILVRA 15%</span></div></div></div><div className="form-section-title"><span>03</span><div><b>Buyer delivery</b><small>Private until payment is confirmed.</small></div></div><label>Download link or access instructions<textarea required minLength={5} maxLength={2000} value={form.deliveryInstructions} onChange={e=>setForm({...form,deliveryInstructions:e.target.value})} placeholder="Paste a download link or explain how the buyer accesses the product."/></label><p className="form-warning">Only share a link that you have permission to distribute. For this first release, files are delivered through the access instructions you provide; secure native file hosting is a later upgrade.</p><label className="rights-check"><input type="checkbox" required checked={rightsConfirmed} onChange={e=>setRightsConfirmed(e.target.checked)}/> I own this product or have permission to sell and distribute it.</label><button className="btn btn-primary btn-wide" disabled={busy}>{busy?'Publishing…':'Publish product'} <ArrowRight size={16}/></button></form></>}
      {section==='dashboard'&&<><div className="page-heading"><div><span className="eyebrow">YOUR PERFORMANCE</span><h1>Your <em>earnings.</em></h1><p>Track creator sales and promoter commissions in one place.</p></div><button className="btn btn-ghost" onClick={()=>loadMine(user)}><Activity size={16}/> Refresh</button></div><div className="stats-grid"><Stat icon={<Store/>} label="Products published" value={String(mine.products.length)}/><Stat icon={<ShoppingBag/>} label="Creator sales" value={String(paidCreator.length)}/><Stat icon={<CircleDollarSign/>} label="Creator earnings" value={money(creatorTotal)}/><Stat icon={<TrendingUp/>} label="Promoter earnings" value={money(promoterTotal)}/></div><div className="dashboard-grid"><section className="data-panel"><div className="panel-heading"><div><h3>Creator sales</h3><p>Confirmed product orders</p></div><BadgeCheck size={18}/></div>{paidCreator.length?paidCreator.map(o=><div className="data-row" key={o.id}><div><b>{o.productTitle}</b><small>{o.paymentStatus} · {o.earningStatus||'awaiting settlement'}</small></div><strong>{money(o.creatorEarningsCents)}</strong></div>):<div className="panel-empty">Your confirmed creator sales will appear here.</div>}</section><section className="data-panel"><div className="panel-heading"><div><h3>Promoter commissions</h3><p>Sales from your referral links</p></div><Share2 size={18}/></div>{paidPromoter.length?paidPromoter.map(o=><div className="data-row" key={o.id}><div><b>{o.productTitle}</b><small>Referral sale · {o.earningStatus||'awaiting settlement'}</small></div><strong>{money(o.promoterCommissionCents)}</strong></div>):<div className="panel-empty">Your referral commissions will appear here.</div>}</section></div><div className="payout-notice"><Wallet size={19}/><div><b>Seller settlement is not activated yet</b><p>SKILVRA records verified earnings. Automatic crypto payouts will only be enabled after the payout provider, account verification and settlement process are tested.</p></div></div></>}
      {section==='promote'&&<><div className="page-heading"><div><span className="eyebrow">GROW WITH REFERRALS</span><h1>Promote & <em>earn.</em></h1><p>Choose products, create tracked links and earn the listed commission when a sale is confirmed.</p></div></div>{referralUrl&&<div className="referral-ready"><div><b>Your referral link is ready</b><p>{referralUrl}</p></div><button className="btn btn-primary" onClick={()=>copy(referralUrl)}><Copy size={15}/> Copy link</button></div>}<div className="data-panel"><div className="panel-heading"><div><h3>Your referral links</h3><p>Clicks are tracked; commissions are credited after verified payment.</p></div><Link2 size={18}/></div>{mine.referrals.length?mine.referrals.map(r=><div className="data-row" key={r.code}><div><b>{r.productTitle}</b><small>{r.clicks} tracked clicks · {window.location.origin}/?product={r.productId}&ref={r.code}</small></div><button className="small-action" onClick={()=>copy(window.location.origin+'/?product='+r.productId+'&ref='+r.code)}><Copy size={14}/> Copy</button></div>):<div className="panel-empty">You haven't created a referral link yet. Browse the marketplace and choose Get link on a product.</div>}</div><h2 className="subsection-title">Products you can promote</h2><div className="product-grid">{products.filter(p=>p.creatorId!==user.uid).map(p=><article className="product-card compact" key={p.id}><div className="product-info"><span className="product-category">{p.category}</span><button className="product-title" onClick={()=>setSelected(p)}>{p.title}</button><p>{p.description}</p><div className="product-bottom"><strong>{money(p.priceCents)}</strong><button className="small-action" onClick={()=>promoteProduct(p)}><Link2 size={14}/> Create link</button></div></div></article>)}</div></>}
    </main>
    <footer className="footer"><span className="logo"><span className="brand-mark"><Zap size={16}/></span>SKILVRA</span><span>Create. Promote. Earn.</span><small>© {new Date().getFullYear()} SKILVRA</small></footer>
    {authModal&&<AuthDialog email={email} setEmail={setEmail} password={password} setPassword={setPassword} register={register} setRegister={setRegister} busy={busy} error={error} notice={notice} onSubmit={submitAuth} onClose={()=>{setAuthModal(false);setError('')}}/>}
  </div>;
}

function Stat({icon,label,value}:{icon:ReactNode;label:string;value:string}){
  return <article className="stat-card"><span className="stat-icon">{icon}</span><small>{label}</small><strong>{value}</strong></article>;
}
function AuthDialog({email,setEmail,password,setPassword,register,setRegister,busy,error,notice,onSubmit,onClose}:{email:string;setEmail:(v:string)=>void;password:string;setPassword:(v:string)=>void;register:boolean;setRegister:(v:boolean)=>void;busy:boolean;error:string;notice:string;onSubmit:(e:FormEvent)=>void;onClose:()=>void}){
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><form className="auth-modal" onSubmit={onSubmit}><button type="button" className="modal-close" onClick={onClose}><X size={18}/></button><span className="brand-mark"><Zap/></span><span className="eyebrow">WELCOME TO SKILVRA</span><h2>{register?'Create your account':'Welcome back.'}</h2><p>One account to create, promote and earn.</p>{notice&&<div className="alert alert-success">{notice}</div>}{error&&<div className="alert alert-error">{error}</div>}<label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required type="password" minLength={6} autoComplete={register?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label><button className="btn btn-primary btn-wide" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={16}/></button><button type="button" className="auth-switch" onClick={()=>setRegister(!register)}>{register?'Already have an account? Sign in':'New to SKILVRA? Create an account'}</button><small className="fine-print">Email verification is required before publishing or buying products.</small></form></div>;
}

import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useState, useEffect, useCallback, useRef } from 'react';
import { settingsApi } from '../../services/api';
import '../../pages/public/cinematic.css';

const sections=[['home','Home'],['how-it-works','How It Works'],['packages','Packages'],['about','About']];
const SLIDE_MS=7000, INTRO_MS=4000;
// Every fresh homepage mount (including browser refresh) gets the full intro.
function shouldOpen(){return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;}
const defaults={studio_address:'San Agustin St, Poblacion 4, Calaca, 4212 Batangas',studio_phone:'0910 831 3847',studio_email:'poseandpics@gmail.com'};
function fromLocation(location){const hash=location.hash.slice(1);return sections.some(([id])=>id===hash)?hash:hash==='gallery'?'packages':location.pathname==='/packages'?'packages':'home';}
export default function PublicLayout(){
  const {user,logout,dashboardPath}=useAuth();const navigate=useNavigate(), location=useLocation();
  const [active,setActive]=useState(()=>fromLocation(location));
  const [opening,setOpening]=useState(()=>fromLocation(location)==='home'&&shouldOpen());
  // Retain intro animation styles until leaving the first Home slide, so the
  // hero zoom and typography do not restart when the four-second overlay ends.
  const [introSequence,setIntroSequence]=useState(opening);
  const [menu,setMenu]=useState(false),[interactions,setInteractions]=useState({}),[settings,setSettings]=useState(defaults);
  const [hidden,setHidden]=useState(document.hidden),[reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [footerVisible,setFooterVisible]=useState(false);const footer=useRef(null);
  const setInteracting=useCallback((key,value)=>setInteractions(prev=>prev[key]===value?prev:{...prev,[key]:value}),[]);
  const go=useCallback(id=>{setActive(id);setMenu(false);setInteractions(prev=>({...prev,catalog:false,reading:false,stageFocus:false}));window.scrollTo({top:0,behavior:'instant'});},[]);
  const advance=useCallback(delta=>{setActive(prev=>sections[(sections.findIndex(([id])=>id===prev)+delta+sections.length)%sections.length][0]);setInteractions(prev=>({...prev,reading:false,catalog:false,stageFocus:false}));},[]);
  const paused=opening||menu||hidden||reduced||footerVisible||Object.values(interactions).some(Boolean);
  useEffect(()=>{if(!opening)return;const timer=setTimeout(()=>setOpening(false),INTRO_MS);return()=>clearTimeout(timer);},[opening]);
  useEffect(()=>{if(active!=='home'||reduced){setOpening(false);setIntroSequence(false);}},[active,reduced]);
  useEffect(()=>{if(paused)return;const timer=setTimeout(()=>advance(1),SLIDE_MS);return()=>clearTimeout(timer);},[active,paused,advance]);
  useEffect(()=>{const handle=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',handle);const mq=window.matchMedia('(prefers-reduced-motion: reduce)'),motion=e=>setReduced(e.matches);mq.addEventListener('change',motion);return()=>{document.removeEventListener('visibilitychange',handle);mq.removeEventListener('change',motion);};},[]);
  useEffect(()=>{if(location.hash==='#contact'){setTimeout(()=>footer.current?.scrollIntoView(),0);return;}go(fromLocation(location));},[location.pathname,location.hash,go]);
  useEffect(()=>{if(!footer.current)return;const observer=new IntersectionObserver(([entry])=>setFooterVisible(entry.intersectionRatio>0.2),{threshold:[0,0.2,0.5]});observer.observe(footer.current);return()=>observer.disconnect();},[]);
  useEffect(()=>{let live=true;settingsApi.get().then(s=>{if(live&&s)setSettings({...defaults,...s});}).catch(()=>{});return()=>{live=false;};},[]);
  const bookPath=user?.role==='client'?'/client/book':user?dashboardPath:'/register';
  function signOut(){logout();setMenu(false);navigate('/');go('home');}
  const nav=<>{sections.map(([id,label])=><button key={id} type="button" className={active===id?'pp-active':''} aria-current={active===id?'page':undefined} onClick={()=>go(id)}>{label}</button>)}</>;
  const address=settings.studio_address||defaults.studio_address,phone=settings.studio_phone||defaults.studio_phone,email=settings.studio_email||defaults.studio_email;
  const hours=Object.entries(settings.business_hours||{}).filter(([,h])=>h&&!h.closed&&h.open&&h.close).map(([day,h])=>`${day} ${h.open}–${h.close}`);
  return <div className={'pp-site'+(opening?' pp-opening':'')+(introSequence&&active==='home'?' pp-intro-sequence':'')}>
    <header className="pp-header" inert={opening}><button className="pp-brand" type="button" onClick={()=>go('home')}>POSE &amp; PICS.<small>PHOTOGRAPHY STUDIO</small></button>
      <nav className={'pp-nav'+(menu?' pp-menu-open':'')} aria-label="Homepage navigation">{nav}</nav>
      <div className="pp-auth">{user?<><Link className="pp-login" to={dashboardPath}>Dashboard ↗</Link><button type="button" className="pp-logout" onClick={signOut}>Logout</button></>:<Link className="pp-login" to="/login">Login ↗</Link>}<button type="button" className="pp-mobile-menu" aria-label="Toggle navigation" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>{menu?'✕':'☰'}</button></div>
    </header>
    <Outlet context={{active,go,advance,bookPath,setInteracting,opening}}/>
    {opening&&<div className="pp-intro" aria-hidden="true"><div className="pp-intro-brand">POSE &amp; PICS.<small>PHOTOGRAPHY STUDIO</small></div></div>}
    {opening&&<div className="pp-intro-flash" aria-hidden="true"/>}
    <footer className="pp-footer" id="contact" ref={footer} inert={opening}><div><div className="pp-brand">POSE &amp; PICS.<small>PHOTOGRAPHY STUDIO</small></div><p>Your moments, beautifully captured.</p></div><div><h3>Contact us</h3><a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)} target="_blank" rel="noopener noreferrer">{address}</a><a href={'tel:'+phone.replace(/[^\d+]/g,'')}>{phone}</a><a href={'mailto:'+email}>{email}</a>{hours.length>0&&<p className="pp-hours">{hours.join(' · ')}</p>}</div><p className="pp-copyright">© 2026 Pose &amp; Pics Photography Studio. All rights reserved.</p></footer>
  </div>;
}

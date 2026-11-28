import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { packagesApi } from '../../services/api';
import HomeSlide from './slides/HomeSlide';
import HowItWorksSlide from './slides/HowItWorksSlide';
import PackagesSlide from './slides/PackagesSlide';
import AboutSlide from './slides/AboutSlide';

export default function Landing() {
  const {active, go, advance, bookPath, setInteracting, opening} = useOutletContext();
  const [packages,setPackages] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState(false);
  const generation=useRef(0), drag=useRef(null), stage=useRef(null), readingTimer=useRef(null);
  const browseTimer=useRef(null);
  const browse=()=>{clearTimeout(browseTimer.current);setInteracting("packageBrowse",true);browseTimer.current=setTimeout(()=>setInteracting("packageBrowse",false),3000);};
  useEffect(()=>()=>{clearTimeout(browseTimer.current);setInteracting("packageBrowse",false);},[active,setInteracting]);
  const load=useCallback(async(background=false)=>{
    const id=++generation.current; if(background!==true)setLoading(true);setError(false);
    try {const data=await packagesApi.getAll();if(id===generation.current)setPackages(data);}
    catch {if(id===generation.current && background!==true){setError(true);setPackages([]);}}
    finally{if(id===generation.current)setLoading(false);}
  },[]);
  useEffect(()=>{load();const refresh=()=>{if(!document.hidden)load(true);};window.addEventListener("focus",refresh);return()=>{generation.current++;window.removeEventListener("focus",refresh);};},[load]);
  useEffect(()=>{if(active!=="packages")return;load(true);const timer=setInterval(()=>{if(!document.hidden)load(true);},30000);return()=>clearInterval(timer);},[active,load]);
  useEffect(()=>{stage.current?.scrollTo({top:0,behavior:'instant'});clearTimeout(readingTimer.current);setInteracting('reading',false);return()=>clearTimeout(readingTimer.current);},[active,setInteracting]);
  function start(e){
    if(!e.isPrimary||e.button!==0||e.target.closest('button,a,input,summary,select,textarea')) return;
    if(e.pointerType==='mouse')e.preventDefault();
    drag.current={x:e.clientX,y:e.clientY,id:e.pointerId};
    e.currentTarget.setPointerCapture(e.pointerId);setInteracting('drag',true);
  }
  function finish(e){const d=drag.current;if(!d||d.id!==e.pointerId)return;drag.current=null;setInteracting('drag',false);const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.2)advance(dx<0?1:-1);}
  function cancel(){drag.current=null;setInteracting('drag',false);}
  return <main className="pp-stage" ref={stage} inert={opening} tabIndex={0} aria-label="Studio slideshow. Swipe horizontally or use the left and right arrow keys."
    onPointerDown={start} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerEnter={e=>{if(e.pointerType==='mouse'&&active==='packages')setInteracting('catalog',true);}}
    onPointerLeave={()=>{setInteracting('catalog',false);if(active==='packages' && stage.current?.contains(document.activeElement) && !document.activeElement.matches(':focus-visible'))document.activeElement.blur();}}
    onFocusCapture={()=>setInteracting('stageFocus',true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setInteracting('stageFocus',false);}}
    onScroll={()=>{clearTimeout(readingTimer.current);setInteracting('reading',true);readingTimer.current=setTimeout(()=>setInteracting('reading',false),2500);}}
    onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();advance(e.key==='ArrowRight'?1:-1);}}}>
    <div key={active} className="pp-slide-enter">
      {active==='home'&&<HomeSlide go={go} bookPath={bookPath}/>}
      {active==='how-it-works'&&<HowItWorksSlide bookPath={bookPath}/>}
      {active==='packages'&&<PackagesSlide packages={packages} loading={loading} error={error} reload={load} bookPath={bookPath} onBrowse={browse}/>}
      {active==='about'&&<AboutSlide bookPath={bookPath}/>}
    </div>
  </main>;
}

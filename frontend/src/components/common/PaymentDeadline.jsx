import {useEffect,useState} from 'react';
export default function PaymentDeadline({appointment}){
 const deadline=Date.parse(appointment?.payment_deadline_at||''),serverNow=Date.parse(appointment?.server_now||'');
 const [remaining,setRemaining]=useState(null);
 useEffect(()=>{
  if(!Number.isFinite(deadline)||!Number.isFinite(serverNow)){setRemaining(null);return;}
  const start=performance.now(),initial=deadline-serverNow;
  const tick=()=>setRemaining(Math.max(0,Math.ceil((initial-(performance.now()-start))/1000)));
  tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer);
 },[deadline,serverNow]);
 if(!Number.isFinite(deadline)||!Number.isFinite(serverNow)||remaining===null)return null;
 const text=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
 return <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 p-3 my-2"><p className="text-xs font-semibold">Payment proof deadline</p><p className="font-mono text-2xl font-bold tabular-nums" aria-label="Estimated time remaining">{text}</p><p className="text-xs mt-1">{remaining>0?'Submit proof before the deadline. The server confirms your reservation.':'Estimated deadline reached. Refresh your booking. If you already paid, contact the studio before sending more money.'}</p><p className="text-xs mt-1">Due {new Date(deadline).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'})} PHT</p></div>;
}

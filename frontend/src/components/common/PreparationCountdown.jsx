import {useEffect,useState} from "react";
import {appointmentsApi} from "../../services/api";
import {formatCountdown} from "../../utils/appointmentTiming.mjs";
export function usePreparation(now,enabled=true,refreshRef=null){
  const [snapshot,setSnapshot]=useState(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!enabled){setSnapshot(null);setFailed(false);return;}
    let live=true,sequence=0;
    async function refresh(){const n=++sequence;try{const data=await appointmentsApi.preparation();if(live&&n===sequence){setSnapshot({...data,offset:Number(data.serverNow)-Date.now()});setFailed(false);}return true;}catch{if(live&&n===sequence)setFailed(true);return false;}}
    if(refreshRef)refreshRef.current=refresh;refresh();const interval=setInterval(refresh,5000);
    window.addEventListener("pose:session-changed",refresh);
    return()=>{live=false;if(refreshRef)refreshRef.current=null;clearInterval(interval);window.removeEventListener("pose:session-changed",refresh);};
  },[enabled]);
  const remaining=snapshot?Math.max(0,Math.ceil((snapshot.readyAt-(now+snapshot.offset))/1000)):0;
  return {known:!!snapshot&&!failed,failed,remaining,active:remaining>0,ongoing:!!snapshot?.ongoing,token:snapshot?.token,minutes:snapshot?.minutes??0};
}
export default function PreparationCountdown({state}){
  if(!state.known)return <div className="border rounded-xl p-3 mb-3 text-xs text-gray-500">{state.failed?"Preparation status unavailable. Refresh and retry.":"Checking studio readiness..."}</div>;
  if(state.ongoing)return null;
  return <div className="border border-gray-200 bg-gray-50 rounded-xl p-3 mb-3"><p className="text-sm font-semibold">{state.active?"Studio Preparation":"Studio Preparation Ready"}</p>{state.active&&<><p className="font-mono tabular-nums text-xl font-semibold text-amber-700 mt-1">{formatCountdown(state.remaining)}</p><p className="text-xs text-gray-500 mt-1">Preparing for the next customer · {state.minutes} min buffer</p><div className="h-1.5 bg-gray-200 rounded-full mt-2 overflow-hidden"><div className="h-full bg-amber-600 rounded-full" style={{width:Math.min(100,Math.max(0,100*(1-state.remaining/(state.minutes*60))))+"%"}}/></div></>}</div>;
}

import PhotoRelease from "../../components/common/PhotoRelease";
import OperatorWorkload,{useOperatorWorkload,ProcessingOperator} from "../../components/common/OperatorWorkload";
import {isProcessing} from "../../utils/photoRelease.mjs";
import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { useContentFade } from "../../utils/useContentFade";
import PersonAvatar from "../../components/common/PersonAvatar";
import { useEffect, useState, useRef } from "react";
import AppointmentCountdown, { useScheduleClock } from "../../components/common/AppointmentCountdown";
import { scheduleTiming } from "../../utils/appointmentTiming.mjs";
import PreparationCountdown,{usePreparation} from "../../components/common/PreparationCountdown";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { appointmentsApi } from "../../services/api";
import StaffAssignment, { assignedStaffName, assignedTo, useStaffOptions } from "../../components/common/StaffAssignment";
import BookingScanner from "./Scanner";
import SessionStatus from "../../components/common/SessionStatus";
import { notificationTime, studioToday } from "../../utils/date";
const bySchedule=(a,b)=>`${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
const scheduled=a=>Date.parse(a.date+"T"+(String(a.time).length===5?a.time+":00":a.time)+"+08:00");
const arrival=a=>{const n=Date.parse(a.checked_in_at||"");return Number.isFinite(n)?n:Number.MAX_SAFE_INTEGER;};
const queueNumber=a=>Number(a.queue_number)>0?Number(a.queue_number):Number.MAX_SAFE_INTEGER;
const byQueue=(a,b)=>scheduled(a)-scheduled(b)||arrival(a)-arrival(b)||queueNumber(a)-queueNumber(b)||String(a.id).localeCompare(String(b.id));
const eligibleNow=(a,now)=>Number.isFinite(scheduled(a))&&scheduled(a)<=now&&["verified","fully_paid"].includes(a.payment_status)&&Number(a.total_price)>0&&Math.round(Number(a.amount_paid||0)*100)>=Math.round(Number(a.total_price)*100);
export default function AdminQueue(){
  const {user}=useAuth(),{toast}=useToast();const isAdmin=user?.role==="admin";
  const staffRefresh=useRef(null),prepRefresh=useRef(null),workloadRefresh=useRef(null);
  const staffOptions=useStaffOptions(isAdmin,staffRefresh);
  const now=useScheduleClock();
  const prep=usePreparation(now,true,prepRefresh);
  const workload=useOperatorWorkload(true,workloadRefresh);
  const currentOperator=workload.operators.find(o=>o.id===user?.id);
  const operatorBusy=workload.known&&Boolean(currentOperator?.processing);
  const [date,setDate]=useState(studioToday),[appointments,setAppointments]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [refreshing,setRefreshing]=useState(false),[lastUpdated,setLastUpdated]=useState(null);
  const refreshingRef=useRef(false),loadSequence=useRef(0);
  async function load(){const n=++loadSequence.current;try{const rows=await appointmentsApi.getAll();if(n===loadSequence.current){setAppointments(rows);setError("");}return true;}catch(e){if(n===loadSequence.current)setError(e.message||"Unable to load queue.");return false;}}
  async function refreshAll(){if(refreshingRef.current)return;refreshingRef.current=true;setRefreshing(true);try{const results=await Promise.all([load(),...([prepRefresh,workloadRefresh,...(isAdmin?[staffRefresh]:[])].map(ref=>ref.current?ref.current():Promise.resolve(false)))]);if(results.every(Boolean)){setLastUpdated(new Date());toast("Queue refreshed.","success");}else toast("Some queue data could not be refreshed. Please retry.","error");}catch(e){toast(e.message||"Refresh failed. Please retry.","error");}finally{refreshingRef.current=false;setRefreshing(false);}}
  useEffect(()=>{load();const id=setInterval(()=>{if(!document.hidden&&!refreshingRef.current)load();},10000);window.addEventListener("pose:session-changed",load);return()=>{loadSequence.current++;clearInterval(id);window.removeEventListener("pose:session-changed",load);};},[]);
  const queueFade = useContentFade(date, 320);
  const confirmed=appointments.filter(a=>["confirmed","rescheduled"].includes(a.status)&&a.date===date).sort(bySchedule);
  const waiting=appointments.filter(a=>["waiting","checked_in"].includes(a.status)&&a.date===studioToday()).sort(byQueue);
  const nextEligible=waiting.find(a=>eligibleNow(a,now));
  const nextEarly = !nextEligible && isAdmin ? waiting.find(a=>scheduleTiming(a,now,"admin").canStartEarly) : null;
  const ongoing=appointments.filter(a=>a.status==="now_serving").sort(bySchedule);
  const staleSessions=ongoing.filter(a=>a.date!==studioToday());
  async function act(action,a,preparationToken=null){if(busy)return;
        if(action==="start" && preparationToken && !window.confirm("Confirm that studio cleanup and preparation are complete. Start this customer now? All other booking checks still apply."))return;
        if(action==="checkin" && !window.confirm(
          scheduleTiming(a,now,user?.role).adminOverride ? "Approve early check-in? Confirm that you verified the client's identity and physical presence." : "Confirm that you verified the client's identity and physical presence."
        )) return;
        const early = action==="start" && scheduleTiming(a,Date.now(),user?.role).canStartEarly;
        if(early && !window.confirm("Start the full photography session early, even outside regular operating hours? Confirm that the studio and customer are physically ready. Blocked periods, other bookings and preparation checks still apply.")) return;
        setBusy(true);try{if(action==="checkin")await appointmentsApi.checkIn(a.id,"manual",true);else if(action==="start")await appointmentsApi.startSession(a.id,"manual",early,preparationToken);else await appointmentsApi.completeSession(a.id,"manual");toast(action==="checkin"?"Client added to queue.":action==="start"?"Session started.":"Photography completed. Preparing photos.","success");await load();window.dispatchEvent(new Event("pose:session-changed"));}catch(e){toast(e.message||"Unable to update session.","error");await load();}finally{setBusy(false);}}
  const processing=appointments.filter(isProcessing).sort((a,b)=>String(a.service_end_at||"").localeCompare(String(b.service_end_at||"")));
  async function release(a){if(busy)return;setBusy(true);try{await appointmentsApi.releasePhotos(a.id);toast("Photos released.","success");await load();window.dispatchEvent(new Event("pose:session-changed"));}catch(e){toast(e.message||"Unable to confirm release.","error");await load();}finally{setBusy(false);}}
  async function assignProcessing(a,id,expected){if(busy)return;setBusy(true);try{await appointmentsApi.assignProcessingOperator(a.id,id,expected);toast("Processing assignment updated.","success");await load();window.dispatchEvent(new Event("pose:session-changed"));}catch(e){toast(e.message||"Unable to hand off processing.","error");await load();window.dispatchEvent(new Event("pose:session-changed"));}finally{setBusy(false);}}
  const sections=[{title:"Confirmed / Upcoming",rows:confirmed,empty:"No confirmed appointments on this date.",type:"checkin"},{title:"In Queue",rows:waiting,empty:"No clients waiting today.",type:"start"},{title:"Ongoing Session",rows:ongoing,empty:"No active session.",type:"complete"}];
  return <div className="animate-fade-in"><div className="flex flex-wrap items-center justify-between gap-4 mb-5"><div><h1 className="text-2xl font-semibold">Queue Management</h1><p className="text-sm text-gray-500 mt-1">Check in, start and complete photography sessions.</p></div><div className="flex items-center gap-2 flex-wrap"><button type="button" onClick={refreshAll} disabled={refreshing} aria-busy={refreshing} className="relative z-10 pointer-events-auto cursor-pointer border rounded-lg px-4 py-2 text-sm disabled:opacity-50"><span className={refreshing?"inline-block animate-spin mr-2":"inline-block mr-2"} aria-hidden="true">↻</span>{refreshing?"Refreshing…":"Refresh"}</button>{lastUpdated&&<span className="text-xs text-gray-500" role="status">Last updated: {lastUpdated.toLocaleTimeString("en-PH",{timeZone:"Asia/Manila"})}</span>}</div></div>
    {staleSessions.length>0&&<p role="alert" className="border border-amber-300 rounded-xl p-3 text-sm text-amber-700 mb-3">An unfinished session from a previous date is blocking new photography. Verify the actual studio situation and use Complete Session only if photography has finished. Contact Admin if recovery is needed.</p>}
    <BookingScanner onChanged={load} operatorState={workload}/><PreparationCountdown state={prep}/><OperatorWorkload state={workload} user={user}/>{operatorBusy&&<p className="text-xs text-amber-600 mb-3">Finish or hand off your pending photo processing before starting photography.</p>}{error&&<p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
    <div ref={queueFade} className="grid grid-cols-1 xl:grid-cols-3 gap-4">{sections.map(section=><section key={section.type} className="bg-white border border-gray-200 rounded-2xl p-4 min-w-0"><header className="flex items-center justify-between gap-2 mb-3"><h2 className="font-semibold text-sm">{section.title}</h2><span className="text-xs rounded-full bg-gray-100 px-2 py-1">{section.rows.length}</span></header>{section.type==="checkin"&&<label className="block text-xs text-gray-500 mb-3">Appointment date<input type="date" value={date} onChange={e=>setDate(e.target.value||studioToday())} className="block w-full border rounded-lg p-2 mt-1"/></label>}{section.type!=="checkin"&&<p className="text-xs text-gray-500 mb-3">{section.type==="start"?"Today's checked-in clients":"Live sessions"}</p>}
    {!section.rows.length&&<p className="text-sm text-gray-500 py-6 text-center">{section.empty}</p>}{section.rows.map(a=><article key={a.id} className="pp-content-enter border border-gray-200 rounded-xl p-3 mb-3"><div className="font-semibold text-sm flex items-center gap-2"><PersonAvatar id={a.client?.id || a.client_id} name={a.client?.name}/>{a.client?.name||"Client"}</div><p className="text-xs text-gray-500 mt-1">{a.package?.name||"Photography session"}</p><p className="text-xs font-mono mt-1 break-all">{a.tracking_number}</p>
      {section.type!=="complete"&&<AppointmentCountdown appointment={a} now={now} role={user?.role}/>}
      {section.type==="checkin"?<p className="text-xs mt-2">{a.date} · {formatTime12(a.time)}</p>:section.type==="start"?<><p className="text-sm font-semibold mt-2">Queue #{a.queue_number??"—"}</p><p className="text-xs text-gray-500">Checked in: {notificationTime(a.checked_in_at)||"—"}</p></>:<><p className="text-xs text-gray-500 mt-2">Started: {notificationTime(a.service_start_at)||"—"}</p><div className="my-2"><SessionStatus appointment={a}/></div><p className="text-xs text-gray-500">Actual operator: {workload.operators.find(o=>o.id===a.checked_in_by)?.name||"Unavailable / not recorded"}</p></>}
      {isAdmin&&section.type!=="complete"?<StaffAssignment appointment={a} options={staffOptions} operatorState={workload} onChanged={updated=>setAppointments(rows=>rows.map(row=>row.id===updated.id?updated:row))}/>:<p className="text-xs text-gray-500 mt-2">Assigned Operator: {assignedStaffName(a)}{!isAdmin&&assignedTo(a,user?.id)?" (You)":""}</p>}
      <button type="button" disabled={busy||(!isAdmin&&section.type!=="checkin"&&!assignedTo(a,user?.id))||(section.type==="checkin"&&!scheduleTiming(a,now,user?.role).canCheckIn)||(section.type==="start"&&(operatorBusy||ongoing.length>0||prep.ongoing||!prep.known||prep.active||(nextEligible?.id!==a.id&&nextEarly?.id!==a.id)))} onClick={()=>act(section.type,a)} className="w-full mt-3 bg-gray-900 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-40">{section.type==="checkin"?(scheduleTiming(a,now,user?.role).adminOverride?"Early Check-in (Admin Override)":"Check In"):section.type==="start"?(prep.active?"Preparing Studio…":scheduleTiming(a,now,user?.role).canStartEarly?"Start Early (Admin)":"Start Session"):"Complete Session"}</button>{section.type==="start"&&isAdmin&&!operatorBusy&&prep.known&&prep.active&&prep.token&&!prep.ongoing&&!ongoing.length&&(nextEligible?.id===a.id||nextEarly?.id===a.id)&&<button type="button" disabled={busy} onClick={()=>act("start",a,prep.token)} className="w-full mt-2 border rounded-lg py-2 text-xs font-semibold disabled:opacity-40">Preparation Complete (Admin Override)</button>}</article>)}
    </section>)}</div>
    <section className="bg-white border border-gray-200 rounded-2xl p-4 mt-4"><header className="flex items-center justify-between gap-2 mb-3"><h2 className="font-semibold">Photo Processing</h2><span className="text-xs rounded-full bg-gray-100 px-2 py-1">{processing.length}</span></header><p className="text-xs text-gray-500 mb-3">Select and print photos, then confirm handover. Unreleased jobs remain here across dates.</p>{!processing.length?<p className="text-sm text-gray-500 py-4 text-center">No photos awaiting release.</p>:<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{processing.map(a=><article key={a.id} className="border rounded-xl p-3"><p className="font-semibold text-sm">{a.client?.name||"Client"}</p><p className="text-xs text-gray-500">{a.package?.name} · {a.tracking_number}</p><ProcessingOperator appointment={a} state={workload} user={user} busy={busy} onAssign={(id,expected)=>assignProcessing(a,id,expected)}/><PhotoRelease appointment={a} busy={busy||currentOperator?.status==="taking_pictures"} onRelease={()=>release(a)}/></article>)}</div>}</section></div>;
}

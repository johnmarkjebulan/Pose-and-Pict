import {SlotTimeEntry} from "../../components/common/EditableTime";
import PhotoRelease from "../../components/common/PhotoRelease";
import {isProcessing,displayStatus} from "../../utils/photoRelease.mjs";
import { formatTime12 } from "../../utils/timeDisplay.mjs";
import SessionStatus from "../../components/common/SessionStatus";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { rescheduleDetails } from "../../utils/rescheduleDetails.mjs";
import { scheduleTiming } from "../../utils/appointmentTiming.mjs";
import { QRCodeSVG } from "qrcode.react";
import { canShowConfirmation } from "../../components/common/BookingConfirmation";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { appointmentsApi, packagesApi, settingsApi, availabilityApi } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import { studioToday, studioAppointmentDate } from "../../utils/date";

export default function ClientAppointments() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [appointments, setAppointments] = useState([]);
  const [addons, setAddons] = useState([]);
  const [settings, setSettings] = useState({ cancellation_hours: 24, reschedule_hours: 24,  });
  const [expandedQR, setExpandedQR] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionNote, setActionNote] = useState("");
  const [searchParams,setSearchParams]=useSearchParams();
  const [preferredDate,setPreferredDate]=useState("");
  const [preferredTime,setPreferredTime]=useState("");
  const [preferredSlots,setPreferredSlots]=useState([]);
  const [slotLoading,setSlotLoading]=useState(false);
  const [slotError,setSlotError]=useState("");
  const [requestBusy,setRequestBusy]=useState(false);

  const load = async () => {
    if (!user) return;
    try {
      const [appts, addonsData, studioSettings] = await Promise.allSettled([
        appointmentsApi.getAll(),
        packagesApi.getAddons(),
        settingsApi.get(),
      ]);
      if (appts.status === "fulfilled") {
        setAppointments([...appts.value].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""))));
      } else {
        toast(appts.reason?.message || "Could not load your appointments.", "error");
      }
      if (addonsData.status === "fulfilled") setAddons(addonsData.value);
      if (studioSettings.status === "fulfilled" && studioSettings.value) setSettings(studioSettings.value);
    } catch (err) {
      toast(err.message || "Failed to load appointments.", "error");
    }
  };

  useEffect(() => {
    load();
    const poll = window.setInterval(() => { if (!document.hidden) appointmentsApi.getAll().then((rows) => setAppointments(rows.sort((a,b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""))))).catch(() => {}); }, 10000);
    return () => window.clearInterval(poll);
  }, [user]);

  const active = appointments.filter(a =>
    ["pending", "confirmed", "cancellation_requested", "reschedule_requested",
      "rescheduled", "checked_in", "waiting", "now_serving"].includes(a.status)||isProcessing(a)
  );
  const past = appointments.filter(a =>
    ["completed", "cancelled", "no_show"].includes(a.status)&&!isProcessing(a)
  );


  const canCancel = (appt) => {
    if (!["pending", "confirmed", "rescheduled"].includes(appt.status)) return false;
    const apptDateTime = studioAppointmentDate(appt.date, appt.time);
    const hoursUntil = (apptDateTime.getTime() - Date.now()) / 3_600_000;
    return hoursUntil > settings.cancellation_hours;
  };

  const canReschedule = appt => ["confirmed","rescheduled"].includes(appt.status) && scheduleTiming(appt).scheduled > Date.now();
  function openReschedule(appt) {
    setPreferredDate("");setPreferredTime("");setPreferredSlots([]);setSlotError("");setSlotLoading(false);
    setActionNote("");setConfirmAction({type:"reschedule",apptId:appt.id});
  }
  useEffect(()=>{
    const id=searchParams.get("reschedule");
    const appt=appointments.find(a=>a.id===id);
    if(!appt)return;
    if(canReschedule(appt))openReschedule(appt);
    else toast("This appointment is no longer eligible for rescheduling.","info");
    setSearchParams({}, {replace:true});
  },[appointments,searchParams]);
  const requestAppt=appointments.find(a=>a.id===confirmAction?.apptId);
  const requestId=requestAppt?.id, requestPackage=requestAppt?.package_id, originalDate=requestAppt?.date, originalTime=requestAppt?.time;
  useEffect(()=>{
    if(confirmAction?.type!=="reschedule" || !preferredDate || !requestId)return;
    let active=true;setSlotLoading(true);setSlotError("");setPreferredSlots([]);setPreferredTime("");
    availabilityApi.getDate(preferredDate,requestId,requestPackage).then(data=>{
      if(active)setPreferredSlots((data.slots||[]).filter(s=>s.available && !(preferredDate===originalDate && s.time===String(originalTime).slice(0,5))));
    }).catch(err=>{if(active)setSlotError(err.message||"Unable to load times.");}).finally(()=>{if(active)setSlotLoading(false);});
    return ()=>{active=false;};
  },[confirmAction?.type,preferredDate,requestId,requestPackage,originalDate,originalTime]);

  const handleCancelRequest = async (appt) => {
    if (!user) return;
    try {
      await appointmentsApi.update(appt.id, { status: "cancellation_requested", cancellation_reason: actionNote });
      toast("Cancellation request submitted. An admin will review it shortly.", "info");
      setConfirmAction(null);
      setActionNote("");
      await load();
    } catch (err) {
      toast(err.message || "Failed to submit cancellation request.", "error");
    }
  };

  const handleRescheduleRequest = async (appt) => {
    if(!user || requestBusy || !canReschedule(appt) || !preferredDate || !preferredSlots.some(s=>s.time===preferredTime) || !actionNote.trim()) return;
    setRequestBusy(true);
    try {
      await appointmentsApi.update(appt.id,{status:"reschedule_requested",reschedule_reason:actionNote,preferred_date:preferredDate,preferred_time:preferredTime});
      toast("Reschedule request submitted. Your original slot stays reserved until Admin approval.","info");
      setConfirmAction(null);setActionNote("");await load();
    }catch(err){toast(err.message||"Failed to submit reschedule request.","error");}
    finally{setRequestBusy(false);}
  };

  const confirmingAppt = confirmAction
    ? appointments.find(a => a.id === confirmAction.apptId) || null
    : null;

  const renderAppt = (appt) => {
    const pkg = appt.package;
    const apptAddons = addons.filter(a => appt.addon_ids && appt.addon_ids.includes(a.id));
    const showQR = canShowConfirmation(appt);
    const qrValue = appt.qr_payload;
    const qrExpanded = expandedQR === appt.id;
    const cancelable = canCancel(appt);
    const reschedulable = canReschedule(appt);
    const hoursUntil = (studioAppointmentDate(appt.date, appt.time).getTime() - Date.now()) / 3_600_000;

    return (
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden card-shadow">
        {/* Header */}
        <div className="bg-gray-50 p-4 sm:p-6 border-b border-gray-200">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <p className="text-gray-400 text-xs uppercase tracking-wider mb-1">Tracking Number</p>
              <p className="tracking-number text-2xl font-bold text-gray-900">{appt.tracking_number}</p>
              <p className="text-gray-400 text-xs mt-1">Booked on {new Date(appt.created_at).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" })}</p>
            </div>
            <div className="flex flex-col gap-2 items-end">
              <StatusBadge status={displayStatus(appt)} />
              <StatusBadge status={appt.payment_status} />
            </div>
          </div>
        </div>

        <div className="mx-4"><PhotoRelease appointment={appt}/></div>{appt.status === 'completed'&&!appt.photo_stage && <p className="mx-4 mt-4 text-sm text-gray-500">Your session is complete. Thank you for visiting the studio!</p>}
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {/* Left column */}
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Package</p>
              <p className="text-gray-900 font-semibold">{pkg?.name}</p>
              <p className="text-gray-500 text-xs mt-0.5">{pkg?.duration}-minute session · Up to {pkg?.max_people} people</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Schedule</p>
              <p className="text-gray-900 font-semibold">
                {new Date(appt.date + "T12:00:00").toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
              </p>
              <p className="text-gray-400 text-xs font-mono mt-0.5">{formatTime12(appt.time)}</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Guests</p>
              <p className="text-gray-700">{appt.num_people} {appt.num_people === 1 ? "person" : "people"}</p>
            </div>
            {appt.special_requests && (
              <div>
                <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Special Requests</p>
                <p className="text-gray-500 text-sm italic">"{appt.special_requests}"</p>
              </div>
            )}
            {apptAddons.length > 0 && (
              <div>
                <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Add-ons</p>
                {apptAddons.map(a => (
                  <p key={a.id} className="text-gray-500 text-xs">• {a.name} (+₱{a.price.toLocaleString()})</p>
                ))}
              </div>
            )}

            {appt.status==="reschedule_requested" && <div className="rounded-xl border border-amber-200 p-3 text-sm space-y-1"><p className="font-semibold">Reschedule request pending</p><p>Your original appointment remains reserved until Admin approval. The preferred slot is not guaranteed.</p>{rescheduleDetails(appt.reschedule_reason).preferred_date && <p>Preferred: {rescheduleDetails(appt.reschedule_reason).preferred_date} · {formatTime12(rescheduleDetails(appt.reschedule_reason).preferred_time)} PHT</p>}{rescheduleDetails(appt.reschedule_reason).late && <p>Short-notice request — Admin approval required.</p>}</div>}
            {rescheduleDetails(appt.reschedule_reason).decision === "denied" && appt.status === "confirmed" && <div className="rounded-xl border border-gray-200 p-3 text-sm">Reschedule request denied. Original schedule retained. {rescheduleDetails(appt.reschedule_reason).admin_reason}</div>}
            {["confirmed","rescheduled"].includes(appt.status) && !reschedulable && <p className="text-xs text-gray-500">Scheduled start has passed. Contact the studio for rescheduling assistance.</p>}
            {/* Action buttons */}
            {(cancelable || reschedulable || ["pending", "confirmed", "rescheduled"].includes(appt.status)) && (
              <div className="flex flex-col gap-2 pt-2">
                {reschedulable && (
                  <button onClick={() => openReschedule(appt)}
                    className="w-full text-left px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition-colors flex items-center gap-2">
                    <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                    Request Reschedule
                  </button>
                )}
                {cancelable ? (
                  <button onClick={() => { setConfirmAction({ type: "cancel", apptId: appt.id }); setActionNote(""); }}
                    className="w-full text-left px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium transition-colors flex items-center gap-2">
                    <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    Request Cancellation
                  </button>
                ) : ["pending", "confirmed", "rescheduled"].includes(appt.status) && hoursUntil > 0 ? (
                  <div className="px-4 py-2.5 rounded-xl border border-orange-200 bg-orange-50 text-orange-700 text-xs leading-relaxed">
                    <span className="font-medium">Cancellation window has passed.</span> Contact the studio directly. Ask the studio about any applicable refund.
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-5">
            {/* Payment Summary */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <p className="text-gray-400 text-xs uppercase tracking-wider mb-3">Payment Summary</p>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-500">Total Amount</span>
                <span className="text-gray-900 font-mono font-semibold">₱{appt.total_price.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-500">Amount Paid</span>
                <span className="text-emerald-600 font-mono">₱{appt.amount_paid.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                <span className="text-gray-500">Remaining Balance</span>
                <span className={`font-mono font-semibold ${appt.remaining_balance > 0 ? "text-gray-900" : "text-emerald-600"}`}>
                  ₱{appt.remaining_balance.toLocaleString()}
                </span>
              </div>
            </div>

            <SessionStatus appointment={appt} />

            {/* Check-in QR code */}
            {showQR && (
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <button onClick={() => setExpandedQR(qrExpanded ? null : appt.id)}
                  className="w-full px-4 py-3 bg-gray-50 hover:bg-gray-100 flex items-center justify-between transition-colors">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.24M16.24 12l1.06 1.06L18 12m-5.76-1.18L12 12m0 0l-1.5 1.5" /><rect x="3" y="3" width="7" height="7" rx="1" strokeWidth={1.5} /><rect x="14" y="3" width="7" height="7" rx="1" strokeWidth={1.5} /><rect x="3" y="14" width="7" height="7" rx="1" strokeWidth={1.5} /></svg>
                    <span className="text-gray-700 text-sm font-medium">My Unique Booking QR Code</span>
                  </div>
                  <svg className={`w-4 h-4 text-gray-400 transition-transform ${qrExpanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </button>
                {qrExpanded && (
                  <div className="p-5 flex flex-col items-center gap-3 border-t border-gray-100">
                    <div className="pp-qr-paper bg-white border border-gray-100 rounded-xl p-3">
                      <QRCodeSVG value={qrValue} size={210} fgColor="#111827" bgColor="#ffffff" level="M" />
                    </div>
                    <p className="text-gray-400 text-xs text-center leading-relaxed">Show this secure QR to Admin or Staff. They verify your booking and check you in before starting your session. QR scans do not start your session automatically.</p>
                  </div>
                )}
              </div>
            )}

            {["confirmed", "rescheduled"].includes(appt.status) && !showQR && (
              <div className="border border-amber-200 bg-amber-50 text-amber-800 p-3 rounded-xl text-xs">Booking QR is currently unavailable. Refresh your booking details.</div>
            )}
            {/* CTA buttons */}
            {appt.payment_status === "payment_required" && (
              <Link to="/client/bookings"
                className="block text-center bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 rounded-xl text-sm transition-colors">
                Upload Payment Proof →
              </Link>
            )}
            {appt.payment_status === "payment_submitted" && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3 text-yellow-700 text-sm text-center">
                Payment under review · Admin will verify within 24 hrs
              </div>
            )}
            {appt.payment_status === "rejected" && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                <p className="text-red-700 text-sm font-medium mb-1">Payment rejected</p>
                <Link to="/client/bookings" className="text-red-600 text-xs underline">Upload a new proof →</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">My Appointments</h1>
          <p className="text-gray-500 text-sm mt-1">Track your active and upcoming sessions.</p>
        </div>
        <Link to="/client/book" className="bg-gray-900 hover:bg-gray-800 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">
          + Book New
        </Link>
      </div>

      {active.length === 0 && past.length === 0 && (
        <div className="text-center py-20">
          <p className="text-gray-500 mb-4">{"You don't have any appointments yet."}</p>
          <Link to="/client/book" className="bg-gray-900 hover:bg-gray-800 text-white font-semibold px-6 py-3 rounded-xl text-sm transition-colors">
            Book Your First Session
          </Link>
        </div>
      )}

      {active.length > 0 && (
        <div className="mb-10">
          <h2 className="text-gray-400 text-xs uppercase tracking-wider mb-4">Active & Upcoming</h2>
          <div className="flex flex-col gap-6">
            {active.map(appt => <div key={appt.id}>{renderAppt(appt)}</div>)}
          </div>
        </div>
      )}

      {past.length > 0 && (
        <div>
          <h2 className="text-gray-400 text-xs uppercase tracking-wider mb-4">Past Appointments</h2>
          <div className="flex flex-col gap-6">
            {past.map(appt => <div key={appt.id}>{renderAppt(appt)}</div>)}
          </div>
        </div>
      )}

      {/* Cancel / Reschedule confirmation modal */}
      {confirmAction && confirmingAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-semibold text-gray-900 mb-1">
              {confirmAction.type === "cancel" ? "Request Cancellation" : "Request Reschedule"}
            </h3>
            <p className="text-gray-500 text-sm mb-4">
              {confirmAction.type === "cancel"
                ? `This will submit a cancellation request for ${confirmingAppt.tracking_number}. The admin will review and process it.`
                : `This will notify the admin that you'd like to reschedule ${confirmingAppt.tracking_number}.`}
            </p>


            {confirmAction.type==="reschedule" && <div className="space-y-3 mb-4">
              <p className="text-xs text-gray-500">Your original slot stays reserved until approval. The preferred slot is not guaranteed.</p>
              {(scheduleTiming(confirmingAppt).scheduled-Date.now())/3600000 < Number(settings.reschedule_hours ?? 48) && <p className="rounded-lg border border-amber-200 p-2 text-xs text-amber-700">Short-notice request. Admin will decide whether to approve it.</p>}
              <label className="block text-xs">Preferred date<input type="date" min={studioToday()} value={preferredDate} disabled={requestBusy} onChange={e=>{setPreferredDate(e.target.value);setPreferredTime("");setPreferredSlots([]);}} className="block w-full border rounded-lg p-2 mt-1" /></label>
              <SlotTimeEntry key={preferredDate} slots={preferredSlots} disabled={requestBusy || !preferredDate || slotLoading} onSelect={setPreferredTime}/>
              <label className="block text-xs">Preferred time<select value={preferredTime} disabled={requestBusy || !preferredDate || slotLoading} onChange={e=>setPreferredTime(e.target.value)} className="block w-full border rounded-lg p-2 mt-1 bg-white"><option value="">{slotLoading?"Loading times...":"Select available time"}</option>{preferredSlots.map(s=><option key={s.time} value={s.time}>{formatTime12(s.time)}</option>)}</select></label>
              {slotError && <p role="alert" className="text-xs text-red-600">{slotError}</p>}
              {preferredDate && !slotLoading && !slotError && !preferredSlots.length && <p className="text-xs text-gray-500">No available replacement times on this date. Choose another date.</p>}
            </div>}
            <div className="mb-4">
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                {confirmAction.type === "cancel" ? "Reason (required)" : "Reason (required)"}
              </label>
              <textarea value={actionNote} onChange={e => setActionNote(e.target.value)}
                placeholder={confirmAction.type === "cancel" ? "Let us know why you're cancelling..." : "Why do you need a new schedule?"}
                rows={3}
                className="w-full bg-gray-50 border border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400 px-3 py-2 rounded-xl outline-none text-sm resize-none transition-colors" />
            </div>

            <div className="flex gap-3">
              <button disabled={requestBusy} onClick={() => { setConfirmAction(null); setActionNote(""); }}
                className="flex-1 px-4 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold rounded-xl text-sm transition-colors">
                Back
              </button>
              <button
                onClick={() => {
                  if (confirmAction.type === "cancel") handleCancelRequest(confirmingAppt);
                  else handleRescheduleRequest(confirmingAppt);
                }}
                disabled={!actionNote.trim() || (confirmAction.type==="reschedule" && (requestBusy || slotLoading || !preferredDate || !preferredSlots.some(s=>s.time===preferredTime) || !canReschedule(confirmingAppt)))}
                className={`flex-1 px-4 py-2.5 font-semibold rounded-xl text-sm transition-colors text-white disabled:opacity-40 disabled:cursor-not-allowed
                  ${confirmAction.type === "cancel" ? "bg-red-600 hover:bg-red-700" : "bg-gray-900 hover:bg-gray-800"}`}>
                {requestBusy ? "Submitting..." : "Confirm Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

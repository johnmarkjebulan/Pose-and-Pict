import {SlotTimeEntry} from "../../components/common/EditableTime";
import {useOperatorWorkload} from "../../components/common/OperatorWorkload";
import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { rescheduleDetails } from "../../utils/rescheduleDetails.mjs";
import { studioToday } from "../../utils/date";
import { useContentFade } from "../../utils/useContentFade";
import PersonAvatar from "../../components/common/PersonAvatar";
import { useState, useEffect } from "react";
import AppointmentCountdown, { useScheduleClock } from "../../components/common/AppointmentCountdown";
import { scheduleTiming } from "../../utils/appointmentTiming.mjs";
import { appointmentsApi, availabilityApi } from "../../services/api.js";
import StaffAssignment, { assignedStaffName, useStaffOptions } from "../../components/common/StaffAssignment";
import {displayStatus} from "../../utils/photoRelease.mjs";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useToast } from "../../contexts/ToastContext";

import { APPOINTMENT_FILTERS, matchesAppointmentFilter } from "../../utils/appointmentFilters.mjs";

function statusBorderColor(status) {
  const map = {
    pending: "border-amber-400",
    confirmed: "border-blue-400",
    checked_in: "border-cyan-400",
    waiting: "border-purple-400",
    now_serving: "border-green-500",
    completed: "border-emerald-400",
    cancelled: "border-red-400",
    no_show: "border-gray-400",
    cancellation_requested: "border-orange-400",
    reschedule_requested: "border-yellow-400",
    rescheduled: "border-sky-400",
    rejected: "border-red-600",
  };
  return map[status] || "border-gray-300";
}

export default function Appointments() {
  const { showToast } = useToast();
  const now = useScheduleClock();
  const staffOptions = useStaffOptions();
  const operatorState=useOperatorWorkload();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rescheduleData, setRescheduleData] = useState({ date: "", time: "" });
  const [showRescheduleInput, setShowRescheduleInput] = useState(false);
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleReason,setRescheduleReason]=useState("");
  const [rescheduleError,setRescheduleError]=useState("");
  function openReschedule(appt){
    const p=appt.status==="reschedule_requested"?rescheduleDetails(appt.reschedule_reason):{};
    setRescheduleReason("");setRescheduleError("");setRescheduleSlots([]);
    setRescheduleData({date:p.preferred_date>=studioToday()?p.preferred_date:"",time:p.preferred_time||""});
    setShowRescheduleInput(true);
  }

  async function load() {
    setLoading(true);
    try {
      const data = await appointmentsApi.getAll();
      setAppointments(data);
    } catch (err) {
      showToast("Failed to load appointments", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      appointmentsApi.getAll().then((rows) => {
        setAppointments(rows);
        setSelected((previous) => previous ? (rows.find((a) => a.id === previous.id) || previous) : null);
      }).catch(() => {});
    }, 20000);
    return () => window.clearInterval(poll);
  }, []);

  useEffect(() => {
    if (!showRescheduleInput || !rescheduleData.date) {
      setRescheduleSlots([]);
      return;
    }
    let active = true;
    setRescheduleLoading(true);setRescheduleError("");setRescheduleSlots([]);
    availabilityApi.getDate(rescheduleData.date, selected?.id, selected?.package_id)
      .then((data) => {
        if (!active) return;
        const slots=(data.slots||[]).filter(slot=>slot.available && !(rescheduleData.date===selected?.date && slot.time===String(selected?.time).slice(0,5)));
        setRescheduleSlots(slots);
        setRescheduleData((current) => ({
          ...current,
          time: slots.some(slot=>slot.time===current.time) ? current.time : "",
        }));
      })
      .catch(err => { if (active) {setRescheduleSlots([]);setRescheduleError(err.message||"Unable to load available times.");} })
      .finally(() => { if (active) setRescheduleLoading(false); });
    return () => { active = false; };
  }, [showRescheduleInput, rescheduleData.date, selected?.id, selected?.package_id]);

  const listFade = useContentFade(`${statusFilter}:${loading}`, 320);
  const detailFade = useContentFade(selected?.id, 350);
  const filtered = appointments.filter(a => matchesAppointmentFilter(a.status, statusFilter));

  async function doAction(id, status, extra = {}) {
    if(actionLoading)return;
    if(['cancelled','rejected'].includes(status)){
      const decision=window.prompt('Record the manual refund decision (or note No payment / Not applicable). This does not send any money.');
      if(!decision?.trim())return;
      extra={...extra,refund_decision:decision.trim()};
    }
    setActionLoading(true);
    try {
      await appointmentsApi.update(id, { status, ...extra });
      showToast("Appointment updated", "success");
      setSelected(null);
      setShowRescheduleInput(false);
      setRescheduleData({ date: "", time: "" });
      await load();
    } catch (err) {
      showToast(err.message || "Action failed", "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleApproveReschedule(appt) {
    if (!rescheduleData.date || !rescheduleSlots.some(s=>s.time===rescheduleData.time) || rescheduleLoading || !rescheduleReason.trim()) {
      showToast("Select an available new date and time and enter a reason.", "error");
      return;
    }
    await doAction(appt.id, "rescheduled", {
      date: rescheduleData.date,
      time: rescheduleData.time,
      reschedule_reason: rescheduleReason,
    });
  }

  function renderActions(appt) {
    if (!appt) return null;
    const s = appt.status;
    const timing = scheduleTiming(appt, now, "admin");
    return (
      <div className="flex flex-col gap-2 mt-4">
        {s === "pending" && (
          <>
            <button
              onClick={() => doAction(appt.id, "confirmed")}
              disabled={actionLoading}
              className="w-full py-2 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              onClick={() => doAction(appt.id, "rejected")}
              disabled={actionLoading}
              className="w-full py-2 rounded bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}
        {["confirmed", "rescheduled"].includes(s) && (
          <>
          <AppointmentCountdown appointment={appt} now={now} role="admin" />
          <button
            onClick={() => {
          if (window.confirm(
            timing.adminOverride ? "Approve early check-in? Confirm that you verified the client's identity and physical presence." : "Confirm that you verified the client's identity and physical presence."
          )) {
            doAction(appt.id, "waiting", {
              identity_verified: true
            });
          }
        }}
            disabled={actionLoading || !timing.canCheckIn}
            className="w-full py-2 rounded bg-cyan-600 text-white font-medium hover:bg-cyan-700 disabled:opacity-50"
          >
            {timing.adminOverride ? "Early Check-in (Admin Override)" : "Check In"}
          </button>
          </>
        )}
        {s === "cancellation_requested" && (
          <>
            <button
              onClick={() => doAction(appt.id, "cancelled")}
              disabled={actionLoading}
              className="w-full py-2 rounded bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50"
            >
              Approve Cancellation
            </button>
          </>
        )}
        {["confirmed","rescheduled","reschedule_requested"].includes(s) && (
          <>
            {s==="reschedule_requested" && <div className="rounded-lg border border-amber-200 p-3 text-sm space-y-1"><p className="font-semibold">Customer reschedule request</p>{rescheduleDetails(appt.reschedule_reason).preferred_date && <p>Preferred: {rescheduleDetails(appt.reschedule_reason).preferred_date} · {formatTime12(rescheduleDetails(appt.reschedule_reason).preferred_time)} PHT</p>}<p className="break-words">Reason: {rescheduleDetails(appt.reschedule_reason).reason || "Not supplied"}</p>{rescheduleDetails(appt.reschedule_reason).late && <p className="text-amber-700">Short-notice request</p>}<p className="text-xs">Original slot is still reserved. Choose the preferred slot if available or agree on an alternative.</p></div>}
            {!showRescheduleInput ? (
              <button
                onClick={() => openReschedule(appt)}
                className="w-full py-2 rounded bg-sky-600 text-white font-medium hover:bg-sky-700"
              >
                {s === "reschedule_requested" ? "Review Reschedule" : "Reschedule Appointment"}
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                <input
                  type="date"
                  min={studioToday()}
                  value={rescheduleData.date}
                  onChange={(e) =>
                    (setRescheduleSlots([]),setRescheduleData({date:e.target.value,time:""}))
                  }
                  className="border rounded px-3 py-2 text-sm"
                />
                <SlotTimeEntry key={rescheduleData.date} slots={rescheduleSlots} disabled={!rescheduleData.date || rescheduleLoading} onSelect={time=>setRescheduleData(d=>({...d,time}))}/>
                <select
                  value={rescheduleData.time}
                  disabled={!rescheduleData.date || rescheduleLoading}
                  onChange={(e) => setRescheduleData((d) => ({ ...d, time: e.target.value }))}
                  className="border rounded px-3 py-2 text-sm bg-white disabled:bg-gray-100"
                >
                  <option value="">{rescheduleLoading ? "Loading times…" : "Select available time"}</option>
                  {rescheduleSlots.map((slot) => (
                    <option key={slot.time} value={slot.time}>{formatTime12(slot.time)} ({slot.remaining} left)</option>
                  ))}
                </select>
                {rescheduleError && <p role="alert" className="text-xs text-red-600">{rescheduleError}</p>}
                {rescheduleData.date && !rescheduleLoading && !rescheduleError && !rescheduleSlots.length && <p className="text-xs text-gray-500">No available replacement times. Choose another date.</p>}
                <label className="text-xs">Admin reason (required)<textarea value={rescheduleReason} maxLength={700} onChange={e=>setRescheduleReason(e.target.value)} rows={3} className="block w-full border rounded px-3 py-2 mt-1 text-sm" /></label>
                <button
                  onClick={() => handleApproveReschedule(appt)}
                  disabled={actionLoading || rescheduleLoading || !rescheduleReason.trim() || !rescheduleSlots.some(s=>s.time===rescheduleData.time)}
                  className="w-full py-2 rounded bg-sky-600 text-white font-medium hover:bg-sky-700 disabled:opacity-50"
                >
                  Confirm New Schedule
                </button>
                <button
                  onClick={() => setShowRescheduleInput(false)}
                  className="w-full py-2 rounded bg-gray-200 text-gray-700 font-medium hover:bg-gray-300"
                >
                  Cancel
                </button>
              </div>
            )}
            {s==="reschedule_requested" && <button
              onClick={() => {const reason=window.prompt("Reason for denying the reschedule request (required):");if(reason?.trim())doAction(appt.id,"confirmed",{reschedule_reason:reason});}}
              disabled={actionLoading}
              className="w-full py-2 rounded bg-gray-600 text-white font-medium hover:bg-gray-700 disabled:opacity-50"
            >Deny Reschedule</button>}
          </>
        )}
        {(["confirmed","rescheduled"].includes(s) && !appt.checked_in_at && timing.scheduled <= now) && (
          <button
            onClick={() => doAction(appt.id, "no_show")}
            disabled={actionLoading}
            className="w-full py-2 rounded bg-gray-600 text-white font-medium hover:bg-gray-700 disabled:opacity-50"
          >
            Mark No Show
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-screen-xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Appointments</h1>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-4">
        {APPOINTMENT_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={statusFilter === key}
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-1 rounded-full text-sm font-medium border transition-colors ${
              statusFilter === key
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-600 border-gray-300 hover:border-gray-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>


      <div className="flex flex-col xl:flex-row gap-6">
        {/* Table */}
        <div ref={listFade} className="flex-1 min-w-0 overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {loading ? (
            <div className="text-center py-16 text-gray-400">Loading...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              No appointments found
            </div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 text-left text-gray-500 uppercase text-xs">
                  <th className="px-3 py-3 font-semibold">Tracking #</th>
                  <th className="px-3 py-3 font-semibold">Client</th>
                  <th className="px-3 py-3 font-semibold">Package / Staff</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Time</th>
                  <th className="px-3 py-3 font-semibold">People</th>
                  <th className="px-3 py-3 font-semibold">Payment</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((appt) => (
                  <tr
                    key={appt.id}
                    onClick={() => {
                      setSelected(appt);
                      setShowRescheduleInput(false);
                      setRescheduleData({ date: "", time: "" });
                    }}
                    className={`border-b border-gray-100 hover:bg-gray-50 cursor-pointer border-l-4 ${statusBorderColor(appt.status)} ${
                      selected?.id === appt.id ? "bg-blue-50" : ""
                    }`}
                  >
                    <td className="px-3 py-3 font-mono text-xs text-gray-700">
                      {appt.tracking_number}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2"><PersonAvatar id={appt.client?.id || appt.client_id} name={appt.client?.name}/><div><div className="font-medium text-gray-800">{appt.client?.name || "—"}</div><div className="text-xs text-gray-400">{appt.client?.email || ""}</div></div></div>
                    </td>
                    <td className="px-3 py-3 text-gray-700">
                      {appt.package?.name || "—"}
                      <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">{appt.photoWorkflow?.assigned_staff_id && <PersonAvatar id={appt.photoWorkflow.assigned_staff_id} name={assignedStaffName(appt)} size={24}/>} {assignedStaffName(appt)}</div>
                    </td>
                    <td className="px-3 py-3 text-gray-700">
                      {appt.date || "—"}
                    </td>
                    <td className="px-3 py-3 text-gray-700">
                      {formatTime12(appt.time) || "—"}
                    </td>
                    <td className="px-3 py-3 text-center text-gray-700">
                      {appt.num_people ?? "—"}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={appt.payment_status} />
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={displayStatus(appt)} />
                    </td>
                    <td className="px-3 py-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(appt);
                          setShowRescheduleInput(false);
                          setRescheduleData({ date: "", time: "" });
                        }}
                        className="text-blue-600 hover:underline text-xs"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Detail Panel */}
        {selected && (
          <div ref={detailFade} className="w-full xl:w-80 flex-shrink-0 bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5 self-start xl:sticky xl:top-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-800">Appointment Detail</h2>
              <button
                onClick={() => setSelected(null)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <div className="font-mono text-lg font-bold text-gray-900 mb-4">
              {selected.tracking_number}
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                  Client
                </div>
                <div className="flex items-center gap-2 font-medium"><PersonAvatar id={selected.client?.id || selected.client_id} name={selected.client?.name} size={40}/>{selected.client?.name || "—"}</div>
                <div className="text-gray-500">{selected.client?.email || "—"}</div>
                <div className="text-gray-500">{selected.client?.mobile || "—"}</div>
              </div>

              <div>
                <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                  Package
                </div>
                <div>{selected.package?.name || "—"}</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                    Date
                  </div>
                  <div>{selected.date || "—"}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                    Time
                  </div>
                  <div>{formatTime12(selected.time) || "—"}</div>
                </div>
              </div>

              <div>
                <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                  People
                </div>
                <div>{selected.num_people ?? "—"}</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                    Total
                  </div>
                  <div>₱{(selected.total_price || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                    Paid
                  </div>
                  <div>₱{(selected.amount_paid || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-400 uppercase font-semibold mb-1">
                    Balance
                  </div>
                  <div>
                    ₱
                    {(
                      (selected.total_price || 0) - (selected.amount_paid || 0)
                    ).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <StatusBadge status={displayStatus(selected)} />
                <StatusBadge status={selected.payment_status} />
              </div>
            </div>

            <StaffAssignment appointment={selected} options={staffOptions} operatorState={operatorState} onChanged={updated=>{setSelected(current=>current?.id===updated.id?updated:current);setAppointments(rows=>rows.map(row=>row.id===updated.id?updated:row));}} />
            {renderActions(selected)}
          </div>
        )}
      </div>
    </div>
  );
}

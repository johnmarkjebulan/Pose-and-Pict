import { useRef as useAppointmentDialogRef } from "react";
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

import { matchesAppointmentFilter } from "../../utils/appointmentFilters.mjs";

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
  const [statusFilter, setStatusFilter] = useState("upcoming");
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const appointmentDialogRef = useAppointmentDialogRef(null);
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
  const todayParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const datePart = type =>
    todayParts.find(part => part.type === type)?.value;

  const today = [
    datePart("year"),
    datePart("month"),
    datePart("day")
  ].join("-");

  const bookingDate = a =>
    String(a.date || "").slice(0, 10);

  const isOverdue = a =>
    matchesAppointmentFilter(a.status, "upcoming") &&
    Boolean(bookingDate(a)) &&
    bookingDate(a) < today;

  const matchesCategory = (a, key) => {
    if (key === "all") return true;

    if (key === "needs-attention") {
      return (
        matchesAppointmentFilter(a.status, "pending") ||
        matchesAppointmentFilter(a.status, "requests") ||
        isOverdue(a)
      );
    }

    if (key === "upcoming") {
      return (
        matchesAppointmentFilter(a.status, "upcoming") &&
        !isOverdue(a)
      );
    }

    if (key === "history") {
      return (
        matchesAppointmentFilter(a.status, "completed") ||
        matchesAppointmentFilter(a.status, "cancelled")
      );
    }

    return matchesAppointmentFilter(a.status, key);
  };

  const adminFilters = [
    { key: "upcoming", label: "Upcoming" },
    { key: "needs-attention", label: "Needs Attention" },
    { key: "in-progress", label: "In Progress" },
    { key: "history", label: "History" },
    { key: "all", label: "All" }
  ];

  const search = query.trim().toLowerCase();

  const scheduleKey = a =>
    bookingDate(a) + "T" + String(a.time || "");

  const filtered = appointments
    .filter(a =>
      matchesCategory(a, statusFilter) &&
      (!dateFilter || bookingDate(a) === dateFilter) &&
      (!search || [
        a.tracking_number,
        a.client?.name,
        a.client?.email,
        a.package?.name,
        assignedStaffName(a)
      ].some(value =>
        String(value || "").toLowerCase().includes(search)
      ))
    )
    .sort((a, b) => {
      const order = scheduleKey(a).localeCompare(scheduleKey(b));

      return ["history", "all"].includes(statusFilter)
        ? -order
        : order;
    });

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  useEffect(() => {
    if (selected?.id && appointmentDialogRef.current &&
        !appointmentDialogRef.current.open) {
      appointmentDialogRef.current.showModal();
    }
  }, [selected?.id]);

  function openAppointment(appt) {
    setSelected(appt);
    setShowRescheduleInput(false);
    setRescheduleData({ date: "", time: "" });
  }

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
      <h1 className="text-2xl font-bold mb-1">Appointments</h1>
      <p className="text-sm text-gray-500 mb-6">
        Manage studio bookings and appointment schedules.
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {adminFilters.filter(f => f.key !== "all").map(f => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setStatusFilter(f.key);
              setPage(1);
            }}
            aria-pressed={statusFilter === f.key}
            className={`text-left rounded-2xl border bg-white p-4 transition-colors ${
              statusFilter === f.key
                ? "border-amber-500"
                : "border-gray-200"
            }`}
          >
            <p className="text-xs text-gray-500">{f.label}</p>
            <p className="text-2xl font-semibold text-gray-900 mt-2">
              {appointments.filter(a =>
                matchesCategory(a, f.key)
              ).length}
            </p>
          </button>
        ))}
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-4">
        {adminFilters.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={statusFilter === key}
            onClick={() => { setStatusFilter(key); setPage(1); }}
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


      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          type="search"
          aria-label="Search appointments"
          placeholder="Search client, tracking number or package"
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setPage(1);
          }}
          className="flex-1 min-w-0 bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm"
        />

        <input
          type="date"
          aria-label="Filter appointment date"
          value={dateFilter}
          onChange={e => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
          className="bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm"
        />

        {(query || dateFilter) && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setDateFilter("");
              setPage(1);
            }}
            className="border border-gray-200 rounded-xl px-4 py-2 text-sm"
          >
            Clear Filters
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-3 lg:hidden">
          {visible.map(appt => (
            <button
              key={appt.id}
              type="button"
              onClick={() => openAppointment(appt)}
              className="w-full text-left bg-white border border-gray-200 rounded-2xl p-4 space-y-3"
            >
              <div className="flex justify-between items-start gap-3">
                <span className="font-mono text-xs text-gray-500">
                  {appt.tracking_number}
                </span>
                <StatusBadge status={displayStatus(appt)} />
              </div>

              <div className="flex items-center gap-3">
                <PersonAvatar
                  id={appt.client?.id || appt.client_id}
                  name={appt.client?.name}
                />

                <div className="min-w-0">
                  <p className="font-semibold break-words text-gray-900">
                    {appt.client?.name || "-"}
                  </p>
                  <p className="text-xs text-gray-500 break-all">
                    {appt.client?.email}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-gray-500">Schedule</p>
                  <p className="font-medium">{appt.date}</p>
                  <p>{formatTime12(appt.time) || "-"}</p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Package</p>
                  <p className="font-medium">
                    {appt.package?.name || "-"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {assignedStaffName(appt)}
                  </p>
                </div>
              </div>

              {isOverdue(appt) && (
                <p className="text-xs font-medium text-red-500">
                  Appointment date has passed
                </p>
              )}

              <div className="flex flex-wrap justify-between items-center gap-2 border-t border-gray-200 pt-3">
                <StatusBadge status={appt.payment_status} />
                <span className="text-xs font-semibold text-gray-700">
                  View Appointment
                </span>
              </div>
            </button>
          ))}

          {loading && (
            <p className="py-8 text-center text-gray-500">
              Loading appointments...
            </p>
          )}

          {!loading && visible.length === 0 && (
            <p className="py-8 text-center text-gray-500">
              No appointments found.
            </p>
          )}
        </div>

        {/* Table */}
        <div ref={listFade} className="hidden lg:block min-w-0 overflow-x-auto rounded-xl border border-gray-200 bg-white">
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
                {visible.map((appt) => (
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

        <div className="flex flex-wrap justify-between items-center gap-3 text-sm text-gray-500">
          <span>
            Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}
            {" - "}
            {Math.min(currentPage * pageSize, filtered.length)}
            {" of "}{filtered.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              className="border border-gray-200 rounded-lg px-3 py-2 disabled:opacity-40"
            >
              Previous
            </button>

            <span>{currentPage} / {pageCount}</span>

            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
              className="border border-gray-200 rounded-lg px-3 py-2 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        {/* Detail Panel */}
        {selected && (
          <dialog
            ref={appointmentDialogRef}
            aria-labelledby="appointment-details-title"
            onCancel={e => {
              e.preventDefault();
              if (!actionLoading) setSelected(null);
            }}
            className="fixed inset-0 m-auto w-full max-w-none max-h-none sm:max-w-xl xl:mr-4 bg-white text-gray-900 p-0 border-0 sm:border sm:border-gray-200 sm:rounded-2xl backdrop:bg-black/70 overflow-hidden"
          >
          <div ref={detailFade} className="flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90dvh]">
            <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-4">
              <h2 id="appointment-details-title" className="font-semibold text-gray-800">Appointment Details</h2>
              <button
                type="button" aria-label="Close appointment details" disabled={actionLoading} onClick={() => setSelected(null)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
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
            </div>

            <div
              className="shrink-0 max-h-[45dvh] overflow-y-auto bg-white border-t border-gray-200 px-4 pt-1 pb-4"
              style={{
                paddingBottom: "max(1rem, env(safe-area-inset-bottom))"
              }}
            >
              {renderActions(selected)}
            </div>
          </div>
          </dialog>
        )}
      </div>
    </div>
  );
}

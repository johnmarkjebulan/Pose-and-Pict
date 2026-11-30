import AppointmentCountdown, { useScheduleClock } from "./AppointmentCountdown";
export default function SessionStatus({ appointment, showSchedule = true }) {
  const now = useScheduleClock();
  const active = appointment?.status === "now_serving";
  if (showSchedule && ["confirmed", "rescheduled"].includes(appointment?.status)) return <AppointmentCountdown appointment={appointment} now={now} />;
  if (!appointment || !["checked_in", "waiting", "now_serving"].includes(appointment.status)) return null;
  const end = appointment.service_end_at ? new Date(appointment.service_end_at).getTime() : NaN;
  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  const overtime = Number.isFinite(end) && now > end;
  const overSeconds = Math.max(0, Math.floor((now-end)/1000));
  const countdown = Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : null;
  return <>{showSchedule && !active && <AppointmentCountdown appointment={appointment} now={now} />}<div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-gray-400 text-xs">Session Status</p><p className="font-semibold text-gray-900 text-sm mt-1">{active ? "Ongoing Session" : "In Queue"}</p></div>{active ? countdown && <div className="text-right"><p className="text-gray-400 text-xs">{overtime?"Overtime":"Time Remaining"}</p><p className="font-mono text-xl font-semibold text-gray-900">{overtime?`+${Math.floor(overSeconds/60)}:${String(overSeconds%60).padStart(2,"0")}`:countdown}</p>{seconds<=300 && <p className="text-xs text-amber-600 font-medium mt-1">{seconds===0?"Overtime — staff must complete the session":seconds<=60?"1 minute or less remaining":"5 minutes or less remaining"}</p>}</div> : appointment.queue_number != null && <div className="text-right"><p className="text-gray-400 text-xs">Queue Number</p><p className="text-xl font-semibold text-gray-900">#{appointment.queue_number}</p></div>}</div></>;
}

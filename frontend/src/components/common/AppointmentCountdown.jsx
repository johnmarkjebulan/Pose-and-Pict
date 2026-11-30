import { useEffect, useState } from "react";
import { scheduleTiming, formatCountdown } from "../../utils/appointmentTiming.mjs";
export function useScheduleClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    const id = window.setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  return now;
}
const formatTime = value => new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value));
export default function AppointmentCountdown({ appointment, now, role = "customer" }) {
  const t = scheduleTiming(appointment, now, role);
  if (!t.confirmed && !t.waiting) return null;
  const label = !t.valid ? "Schedule unavailable" : t.past ? "Appointment date has passed" : t.confirmed ? t.before ? "Regular check-in opens in" : t.late ? "Late arrival - Admin approval required" : "Check-in window is open" : t.startSeconds > 0 ? "Scheduled session starts in" : "Scheduled time reached";
  const seconds = t.confirmed ? t.checkinSeconds : t.startSeconds;
  return <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 my-2 text-sm">
    <p className="text-xs font-semibold text-gray-700">{label}</p>
    {t.valid && !t.past && seconds > 0 && <p className="font-mono tabular-nums text-xl font-semibold text-gray-900 mt-1">{formatCountdown(seconds)}</p>}
    {t.valid && !t.past && <p className="text-xs text-gray-600 mt-1">{t.confirmed ? `Regular check-in: ${formatTime(t.opens)} PHT` : `Scheduled start: ${formatTime(t.scheduled)} PHT`}</p>}
    {!t.paid && <p className="text-xs text-amber-700 mt-1">Full payment must be verified before check-in or session start.</p>}
    {t.canStartEarly && <p className="text-xs text-amber-700 mt-1">Admin may override regular operating hours if the studio is ready and all reservation checks pass.</p>}
    {role === "customer" && t.waiting && t.startSeconds > 0 && <p className="text-xs text-gray-600 mt-1">Your session may begin earlier if approved by Admin.</p>}
    {t.adminOverride && <p className="text-xs text-amber-700 mt-1">Admin may approve early check-in after verifying identity and presence.</p>}
    {t.waiting && t.valid && !t.past && !t.startSeconds && <p className="text-xs text-gray-600 mt-1">Staff or Admin starts the session when the studio and queue are ready.</p>}
    {role === "customer" && t.confirmed && t.valid && !t.past && <p className="text-xs text-gray-600 mt-1">Show your booking QR to Admin or Staff when you arrive.</p>}
  </div>;
}

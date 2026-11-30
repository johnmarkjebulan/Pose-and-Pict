export const EARLY_MINUTES = 5;
export const LATE_MINUTES = 15;
const minute = 60000;
export function scheduleTiming(appointment, now = Date.now(), role = "customer") {
  const date = String(appointment?.date || "");
  const time = String(appointment?.time || "");
  const scheduled = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)
    ? Date.parse(`${date}T${time.length === 5 ? time + ":00" : time}+08:00`) : NaN;
  const dayStart = Date.parse(`${date}T00:00:00+08:00`);
  const valid = Number.isFinite(scheduled) && Number.isFinite(dayStart) && new Date(dayStart + 8*60*minute).toISOString().slice(0,10) === date;
  const sameDay = valid && now >= dayStart && now < dayStart + 24*60*minute;
  const opens = valid ? Math.max(dayStart, scheduled - EARLY_MINUTES*minute) : NaN;
  const paid = ["verified", "fully_paid"].includes(appointment?.payment_status) && Number(appointment?.total_price) > 0 && Math.round(Number(appointment?.amount_paid || 0)*100) >= Math.round(Number(appointment?.total_price)*100);
  const before = valid && now < opens;
  const late = valid && now > scheduled + LATE_MINUTES*minute;
  const confirmed = ["confirmed", "rescheduled"].includes(appointment?.status);
  const waiting = ["waiting", "checked_in"].includes(appointment?.status);
  const adminOverride = confirmed && paid && sameDay && before && role === "admin";
  return { valid, sameDay, paid, before, late, confirmed, waiting, scheduled, opens, adminOverride,
    past: valid && now >= dayStart + 24*60*minute,
    checkinSeconds: valid ? Math.max(0, Math.ceil((opens-now)/1000)) : 0,
    startSeconds: valid ? Math.max(0, Math.ceil((scheduled-now)/1000)) : 0,
    canCheckIn: confirmed && valid && paid && sameDay && (role === "admin" || (!before && !late)),
    canStartEarly: role === "admin" && waiting && valid && paid && sameDay && now < scheduled,
    canStartTime: waiting && valid && paid && sameDay && now >= scheduled };
}
export function formatCountdown(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const d = Math.floor(s/86400), h = Math.floor(s/3600)%24, m = Math.floor(s/60)%60;
  const pad = n => String(n).padStart(2,"0");
  return (d ? `${d}d ` : "") + (d || h ? `${pad(h)}:` : "") + `${pad(m)}:${pad(s%60)}`;
}

const { scheduledTime } = require('./sessionSecurity');
const { dateKeyInTimeZone, weekdayKey, isValidTime } = require('./dateTime');
const { sessionStartError } = require('./bookingQr');
const { validDuration } = require('./schedulingPolicy');
const RESERVED = new Set(['pending','confirmed','rescheduled','cancellation_requested','reschedule_requested','waiting','checked_in','now_serving']);
const minute = 60000;
function earlySessionError({ appointment, role, requested, now, duration, settings, reservations, overrides }) {
  if (role !== 'admin' || requested !== true) return 'Only an Admin can explicitly approve an early session.';
  const prerequisite = sessionStartError(appointment,dateKeyInTimeZone(new Date(now)));
  if (prerequisite) return prerequisite;
  const scheduled = scheduledTime(appointment);
  if (!Number.isFinite(scheduled) || now >= scheduled) return 'Invalid early-start schedule.';
  if (!validDuration(duration)) return 'Package duration is unavailable.';
  const buffer = [0,5,10,15].includes(settings.preparation_buffer_minutes) ? settings.preparation_buffer_minutes : 5;
  const bufferMs = buffer * minute;
  const end = now + Number(duration)*minute;
  const ready = end + bufferMs;
  const at = time => scheduledTime({date:appointment.date,time});
  const dayEnd = at('00:00') + 1440*minute;
  if (ready > dayEnd) return 'Early session and preparation must finish before midnight.';
  if (overrides.some(r=>r.blocked && r.time==='ALL_DAY')) return 'Studio is blocked for this date.';
  const special = overrides.some(r=>!r.blocked && r.time===appointment.time);
  const hours = settings.business_hours?.[weekdayKey(appointment.date)];
  const regular = hours && !hours.closed && isValidTime(hours.open) && isValidTime(hours.close) && now>=at(hours.open) && end<=at(hours.close);
  if (!special && !regular) return 'Early session must fit studio operating hours.';
  const interval = Number(settings.slot_interval_minutes || 60)*minute;
  for (const row of overrides) {
    if (row.blocked && isValidTime(row.time)) {
      const start=at(row.time);
      if (now<start+interval && start<ready) return 'Early session conflicts with a blocked period.';
    }
  }
  for (const row of reservations) {
    if (row.id===appointment.id) continue;
    if (row.status==='now_serving') return 'Complete the current session before starting another.';
    if (row.status==='completed') {
      const actualEnd=new Date(row.service_end_at || '').getTime();
      if (Number.isFinite(actualEnd) && now<actualEnd+bufferMs) return 'Preparation buffer from the previous session is still active.';
      if (!Number.isFinite(actualEnd) && row.date===appointment.date && scheduledTime(row)<=now) return 'Previous session end time requires review.';
      continue;
    }
    if (!RESERVED.has(row.status)) continue;
    if (row.date!==appointment.date) continue;
    const other=scheduledTime(row);
    if (!Number.isFinite(other)) return 'Existing reservation requires review.';
    if (other<=scheduled) return 'An earlier or same-time reservation must be resolved first.';
    if (other<ready) return 'Early session and preparation would overlap another booking.';
  }
  return null;
}
module.exports = { earlySessionError };

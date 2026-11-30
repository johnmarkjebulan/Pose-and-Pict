const { isValidTime, weekdayKey, minutesFromTime } = require('./dateTime');
const { scheduledTime } = require('./sessionSecurity');
const { hasVerifiedFullPayment } = require('./bookingQr');
const validDuration = value => Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 1440;
const overlaps = (a, b, c, d) => a < d && c < b;
function durationSlotError(date, time, duration, settings, occupying, schedules, now = Date.now()) {
  if (!isValidTime(time) || !validDuration(duration)) return 'Invalid session duration or schedule';
  const start = minutesFromTime(time), end = start + Number(duration);
  const timestamp = scheduledTime({ date, time });
  if (!Number.isFinite(timestamp) || timestamp <= now) return 'Past time';
  if (end > 1440) return 'Crosses midnight';
  const hours = settings.business_hours?.[weekdayKey(date)];
  const interval = Number(settings.slot_interval_minutes || 60);
  const regular = hours && !hours.closed && isValidTime(hours.open) && isValidTime(hours.close) && start >= minutesFromTime(hours.open) && start < minutesFromTime(hours.close);
  const special = schedules.some(row => row.time === time && !row.blocked);
  if (!special) {
    if (!regular) return 'Outside studio hours';
    if (end > minutesFromTime(hours.close)) return 'Exceeds closing time';
  }
  const buffer = [0,5,10,15].includes(settings.preparation_buffer_minutes) ? settings.preparation_buffer_minutes : 5;
  if (end + buffer > 1440) return 'Preparation crosses midnight';
  for (const row of schedules) {
    if (row.blocked && isValidTime(row.time)) {
      const blocked = minutesFromTime(row.time);
      if (overlaps(start, end, blocked, blocked + interval)) return 'Blocked session period';
    }
  }
  for (const row of occupying) {
    const t = String(row.time || '');
    const d = row.package?.duration;
    if (!isValidTime(t) || !validDuration(d)) return 'Existing schedule requires review';
    const s = minutesFromTime(t);
    const existingEnd = s + Number(d);
    if (overlaps(start, end, s, existingEnd)) return 'Schedule conflict';
    if (overlaps(start, end + buffer, s, existingEnd + buffer)) return 'Preparation buffer';
  }
  return null;
}
function nextEligibleBooking(rows, now = Date.now()) {
  const arrival = row => {
    const n = Date.parse(row.checked_in_at || '');
    return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
  };
  const queue = row => Number(row.queue_number) > 0 ? Number(row.queue_number) : Number.MAX_SAFE_INTEGER;
  return rows.filter(row => ['waiting','checked_in'].includes(row.status) && hasVerifiedFullPayment(row) && Number.isFinite(scheduledTime(row)) && scheduledTime(row) <= now)
    .sort((a,b) => scheduledTime(a)-scheduledTime(b) || arrival(a)-arrival(b) || queue(a)-queue(b) || String(a.id).localeCompare(String(b.id)))[0] || null;
}
module.exports = { validDuration, overlaps, durationSlotError, nextEligibleBooking };

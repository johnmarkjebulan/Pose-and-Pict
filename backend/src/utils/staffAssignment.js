const { dateTimeInStudioZone, isValidDateKey, isValidTime } = require('./dateTime');
const ASSIGNABLE = ['confirmed', 'rescheduled', 'checked_in', 'waiting'];
const RESERVED = [...ASSIGNABLE, 'cancellation_requested', 'reschedule_requested', 'now_serving'];
function canAssignStaff(status) { return ASSIGNABLE.includes(status); }
function sessionWindow(appointment) {
  if (!isValidDateKey(appointment.date) || !isValidTime(appointment.time)) return null;
  const start = dateTimeInStudioZone(appointment.date, appointment.time).getTime();
  const duration = Number(appointment.package?.duration || 60);
  const scheduled = [start, start + Math.max(1, Number.isFinite(duration) ? duration : 60) * 60000];
  if (appointment.status === 'now_serving' && appointment.service_start_at && appointment.service_end_at) {
    const actual = [new Date(appointment.service_start_at).getTime(), new Date(appointment.service_end_at).getTime()];
    if (actual.every(Number.isFinite) && actual[1] > actual[0]) return actual;
  }
  return scheduled;
}
function overlappingAssignment(target, others) {
  const window = sessionWindow(target);
  if (!window) throw new Error('Invalid appointment schedule.');
  return others.find(other => {
    if (!other || other.id === target.id || !RESERVED.includes(other.status)) return false;
    const existing = sessionWindow(other);
    return existing && window[0] < existing[1] && existing[0] < window[1];
  });
}
module.exports = { canAssignStaff, overlappingAssignment, RESERVED };

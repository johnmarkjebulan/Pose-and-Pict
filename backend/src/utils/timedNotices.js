const crypto = require('node:crypto');
const { dateTimeInStudioZone } = require('./dateTime');
const { hasVerifiedFullPayment } = require('./bookingQr');
function reminderStage(appointment, now = Date.now()) {
  if (!['confirmed','rescheduled'].includes(appointment.status) || !hasVerifiedFullPayment(appointment)) return null;
  const remaining = dateTimeInStudioZone(appointment.date, appointment.time).getTime() - Number(now);
  if (remaining > 0 && remaining <= 3600000) return '1h';
  if (remaining > 3600000 && remaining <= 86400000) return '24h';
  return null;
}
function sessionWarningStage(appointment, now = Date.now()) {
  if (appointment.status !== 'now_serving' || !appointment.service_end_at) return null;
  const remaining = new Date(appointment.service_end_at).getTime() - Number(now);
  if (!Number.isFinite(remaining)) return null;
  if (remaining <= 0) return 'expired';
  if (remaining <= 60000) return '1m';
  if (remaining <= 300000) return '5m';
  return null;
}
// Stable UUID-shaped ID: database primary key deduplicates notices across restarts/workers.
function noticeId(...parts) {
  const hex = crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,32);
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20)}`;
}
module.exports = { reminderStage, sessionWarningStage, noticeId };

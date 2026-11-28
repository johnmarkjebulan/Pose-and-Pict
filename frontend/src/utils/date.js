export const STUDIO_TIME_ZONE = 'Asia/Manila';

export function studioDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function studioToday() {
  return studioDateKey(new Date());
}

export function studioMonthStart() {
  return `${studioToday().slice(0, 7)}-01`;
}

export function studioAppointmentDate(date, time = "00:00") {
  return new Date(`${date}T${time}:00+08:00`);
}

export function notificationTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-PH", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(date) + " PHT";
}

// Sequelize may serialize the same SQL timestamp as createdAt or created_at.
export function feedbackTime(feedback) {
  return formatFeedbackTimestamp([feedback?.created_at, feedback?.createdAt]);
}

export function feedbackReplyTime(feedback) {
  return formatFeedbackTimestamp([feedback?.replied_at, feedback?.repliedAt]);
}

function formatFeedbackTimestamp(values) {
  for (const value of values) {
    if (typeof value !== 'string' && !(value instanceof Date)) continue;
    const formatted = notificationTime(value);
    if (formatted) return formatted;
  }
  return 'Date unavailable';
}

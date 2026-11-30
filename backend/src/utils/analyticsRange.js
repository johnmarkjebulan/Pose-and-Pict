const { dateKeyInTimeZone, dateTimeInStudioZone, isValidDateKey } = require('./dateTime');
const DAY = 86400000;
const dayDate = key => new Date(`${key}T00:00:00Z`);
const dayKey = date => date.toISOString().slice(0, 10);
function parseRange(from, to, now = new Date()) {
  const today = dateKeyInTimeZone(now);
  if (from === undefined && to === undefined) { from = `${today.slice(0, 7)}-01`; to = today; }
  if (typeof from !== 'string' || typeof to !== 'string' || !isValidDateKey(from) || !isValidDateKey(to) || from > to) {
    const error = new Error('Select valid From and To dates. From must not be after To.'); error.status = 400; throw error;
  }
  const days = Math.round((dayDate(to) - dayDate(from)) / DAY) + 1;
  if (days > 3660) { const error = new Error('Select a date range of 10 years or less.'); error.status = 400; throw error; }
  const endExclusive = dayKey(new Date(dayDate(to).getTime() + DAY));
  return { from, to, days, start: dateTimeInStudioZone(from), end: dateTimeInStudioZone(endExclusive) };
}
function summarize(range, appointments, payments) {
  const monthly = range.days > 90;
  const bucketKey = key => monthly ? key.slice(0, 7) : key;
  const buckets = new Map();
  for (let t = dayDate(range.from).getTime(); t <= dayDate(range.to).getTime(); t += DAY) {
    const key = bucketKey(dayKey(new Date(t)));
    if (!buckets.has(key)) buckets.set(key, { date: key, appointments: 0, completed: 0, cancelled: 0, revenue: 0 });
  }
  const appts = appointments.filter(a => a.date >= range.from && a.date <= range.to);
  const verified = payments.filter(p => {
    const d = new Date(p.verified_at || p.createdAt || p.created_at);
    return p.status === 'verified' && d >= range.start && d < range.end;
  });
  const packages = new Map();
  for (const a of appts) {
    const bucket=buckets.get(bucketKey(a.date));
    bucket.appointments++;
    if(a.status==='completed')bucket.completed++;
    if(a.status==='cancelled')bucket.cancelled++;
    if (['cancelled', 'rejected', 'no_show'].includes(a.status)) continue;
    const id = a.package_id;
    if (!packages.has(id)) packages.set(id, { id, name: a.package?.name || 'Unknown package', bookings: 0 });
    packages.get(id).bookings++;
  }
  let totalCents = 0;
  for (const p of verified) {
    const cents = Math.round(Number(p.amount) * 100);
    if (!Number.isFinite(cents)) continue;
    totalCents += cents;
    const key = bucketKey(dateKeyInTimeZone(new Date(p.verified_at || p.createdAt || p.created_at)));
    const bucket = buckets.get(key);
    if (bucket) bucket.revenue += cents;
  }
  return {
    from: range.from, to: range.to, granularity: monthly ? 'month' : 'day',
    totalAppts: appts.length, completedAppts: appts.filter(a => a.status === 'completed').length,
    cancelledAppts: appts.filter(a => a.status === 'cancelled').length,
    totalRevenue: totalCents / 100,
    daily: [...buckets.values()].map(b => ({ ...b, revenue: b.revenue / 100 })),
    packageData: [...packages.values()].sort((a,b) => b.bookings - a.bookings || a.name.localeCompare(b.name)),
  };
}
module.exports = { parseRange, summarize };

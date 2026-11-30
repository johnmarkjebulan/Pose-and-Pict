const { dateKeyInTimeZone, isValidTime, weekdayKey, minutesFromTime, timeFromMinutes } = require('./dateTime');

const { durationSlotError, completedPreparationEnd } = require('./schedulingPolicy');
const { scheduledTime } = require('./sessionSecurity');
const WHOLE_DAY = 'ALL_DAY';
const REMOVED_PREFIX = 'DEL:'; // persistent date-specific hidden start, not a blocked period
const removedTime = time => typeof time === 'string' && time.startsWith(REMOVED_PREFIX) && isValidTime(time.slice(4));
const OCCUPYING_STATUSES = [
  'pending',
  'confirmed',
  'cancellation_requested',
  'reschedule_requested',
  'rescheduled',
  'checked_in',
  'waiting',
  'now_serving',
  'completed',
];

const DEFAULT_HOURS = {
  Mon: { open: '09:00', close: '17:00', closed: false },
  Tue: { open: '09:00', close: '17:00', closed: false },
  Wed: { open: '09:00', close: '17:00', closed: false },
  Thu: { open: '09:00', close: '17:00', closed: false },
  Fri: { open: '09:00', close: '17:00', closed: false },
  Sat: { open: '09:00', close: '17:00', closed: false },
  Sun: { open: '09:00', close: '17:00', closed: true },
};

function parseJsonObject(value, fallback) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return fallback;
}

function normalizeSettings(settings) {
  const raw = settings?.toJSON ? settings.toJSON() : (settings || {});
  return {
    ...raw,
    business_hours: { ...DEFAULT_HOURS, ...parseJsonObject(raw.business_hours, {}) },
    daily_capacity: Math.max(1, Number(raw.daily_capacity || 10)),
    daily_limit_enabled: parseJsonObject(raw.business_hours, {})._daily_limit_enabled !== false,
    slot_capacity: 1,
    preparation_buffer_minutes: [0,5,10,15].includes(parseJsonObject(raw.business_hours, {})._preparation_buffer_minutes) ? parseJsonObject(raw.business_hours, {})._preparation_buffer_minutes : 5,
    slot_interval_minutes: Math.max(5, Math.min(240, Number(raw.slot_interval_minutes || 60))),
  };
}

function generateDefaultSlots(date, settings) {
  const day = weekdayKey(date);
  const hours = settings.business_hours?.[day] || DEFAULT_HOURS[day];
  if (!hours || hours.closed || !isValidTime(hours.open) || !isValidTime(hours.close)) return [];

  const start = minutesFromTime(hours.open);
  const end = minutesFromTime(hours.close);
  if (end <= start) return [];

  const slots = [];
  for (let minute = start; minute < end; minute += settings.slot_interval_minutes) {
    slots.push(timeFromMinutes(minute));
  }
  return slots;
}

function computeDateAvailability(date, settingsInput, appointments = [], schedules = [], { durationMinutes = null, now = Date.now() } = {}) {
  const settings = normalizeSettings(settingsInput);
  const today = dateKeyInTimeZone(new Date(now));
  const overrideMap = new Map(schedules.map((s) => [s.time, s.toJSON ? s.toJSON() : s]));
  const wholeDayBlocked = Boolean(overrideMap.get(WHOLE_DAY)?.blocked);
  const generated = generateDefaultSlots(date, settings);
  const special = schedules
    // Include blocked special starts for administration; they remain unavailable.
    .map((s) => (s.toJSON ? s.toJSON() : s).time)
    .filter(isValidTime);
  const removed = new Set(schedules.filter(s => removedTime(s.time)).map(s => s.time.slice(4)));
  const times = [...new Set([...generated, ...special])].filter(time => !removed.has(time)).sort();

  const occupying = appointments.filter((a) => OCCUPYING_STATUSES.includes(a.status));
  const dailyBooked = occupying.length;
  const dailyRemaining = wholeDayBlocked ? 0 : settings.daily_limit_enabled ? Math.max(0, settings.daily_capacity - dailyBooked) : null;

  const slots = times.map((time) => {
    const override = overrideMap.get(time);
    const blocked = wholeDayBlocked || Boolean(override?.blocked);
    const capacity = 1; // One studio: legacy capacity overrides cannot permit simultaneous reservations.
    const stamp = scheduledTime({ date, time });
    const booked = occupying.filter((a) => {
      if (a.time !== time) return false;
      const ready = completedPreparationEnd(a,date,settings.preparation_buffer_minutes,now);
      return !(stamp > now && ready !== null && stamp >= ready);
    }).length;
    const slotRemaining = Math.max(0, capacity - booked);
    const reason = blocked ? 'Blocked' : stamp <= now ? 'Past time'
      : slotRemaining <= 0 ? 'Slot capacity reached'
      : settings.daily_limit_enabled && dailyRemaining <= 0 ? 'Daily capacity reached'
      : durationMinutes == null ? null : durationSlotError(date, time, durationMinutes, settings, occupying, schedules, now);
    const remaining = reason ? 0 : Math.max(0, settings.daily_limit_enabled ? Math.min(slotRemaining, dailyRemaining) : slotRemaining);
    return {
      time,
      capacity,
      booked,
      remaining,
      blocked,
      available: date >= today && !blocked && remaining > 0,
      reason,
      source: override ? 'override' : 'default',
    };
  });

  const openSlots = slots.filter((slot) => slot.available);
  const day = weekdayKey(date);
  const baseClosed = Boolean(settings.business_hours?.[day]?.closed);
  const hasSpecialOpening = schedules.some((s) => {
    const value = s.toJSON ? s.toJSON() : s;
    return !value.blocked && isValidTime(value.time) && !removed.has(value.time);
  });
  const future = slots.filter(s => !s.blocked && scheduledTime({ date, time: s.time }) > now);
  const allPast = slots.length > 0 && slots.every(s => scheduledTime({ date, time: s.time }) <= now);
  const closed = wholeDayBlocked || date < today || ((baseClosed || generated.length === 0) && !hasSpecialOpening) || future.length === 0;
  const full = !closed && ((settings.daily_limit_enabled && dailyRemaining <= 0) || future.every(s => s.booked >= s.capacity));
  const unavailable = !closed && !full && openSlots.length === 0;
  const limited = !closed && !full && !unavailable && (
    (settings.daily_limit_enabled && dailyRemaining <= Math.ceil(settings.daily_capacity / 2)) ||
    future.some(slot => !slot.available)
  );

  return {
    date,
    weekday: day,
    closed,
    whole_day_blocked: wholeDayBlocked,
    full,
    status: closed ? 'closed' : full ? 'full' : unavailable ? 'unavailable' : limited ? 'limited' : 'available',
    reason: wholeDayBlocked ? 'Blocked' : date < today || allPast ? 'Past time' : closed ? 'No open time' : full ? 'Capacity reached' : unavailable ? 'No fitting session' : null,
    preparation_buffer_minutes: settings.preparation_buffer_minutes,
    daily_capacity: settings.daily_capacity,
    daily_limit_enabled: settings.daily_limit_enabled,
    daily_booked: dailyBooked,
    daily_remaining: dailyRemaining,
    slot_capacity: settings.slot_capacity,
    slot_interval_minutes: settings.slot_interval_minutes,
    slots,
  };
}


module.exports = { WHOLE_DAY, REMOVED_PREFIX, removedTime, OCCUPYING_STATUSES, DEFAULT_HOURS, normalizeSettings, generateDefaultSlots, computeDateAvailability };

const router = require('express').Router();
const multer = require('multer');
const { imageExtension } = require('../../utils/paymentProof');
const { getCurrentQrPath, saveOfficialQr, getCloudOfficialQr } = require('../../utils/studioPaymentQr');
const studioQrUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('qr');

const { StudioSettings, sequelize, Appointment, Package, Schedule } = require('../../models');
const {Op}=require('sequelize');
const {dateKeyInTimeZone}=require('../../utils/dateTime');
const {OCCUPYING_STATUSES}=require('../../utils/availabilityCore');
const {schedulingRulesChanged,settingsConflict}=require('../../utils/studioReliability');
const { authenticate, requireAdmin } = require('../../middleware/auth');
const { isValidTime, minutesFromTime } = require('../../utils/dateTime');
const { DEFAULT_HOURS } = require('../../utils/availability');
const { logActivity } = require('../../utils/activityLog');

const FIELDS = [
  'studio_name', 'studio_address', 'studio_lat', 'studio_lng', 'studio_phone', 'studio_email',
  'business_hours', 'daily_capacity', 'daily_limit_enabled', 'slot_capacity', 'slot_interval_minutes', 'preparation_buffer_minutes',
  'cancellation_hours', 'reschedule_hours',
  'grace_period_minutes', 'qr_gcash_number', 'qr_paymaya_number',
];

function pick(body) {
  const result = {};
  for (const field of FIELDS) if (body[field] !== undefined) result[field] = body[field];
  return result;
}

function validate(data) {
  if (data.daily_limit_enabled !== undefined && typeof data.daily_limit_enabled !== 'boolean') return 'Daily limit must be a boolean.';
  for (const field of ['daily_capacity', 'slot_capacity', 'slot_interval_minutes']) {
    if (data[field] !== undefined) {
      const value = Number(data[field]);
      if (!Number.isInteger(value) || value < 1) return `${field.replace(/_/g, ' ')} must be a positive integer`;
      data[field] = value;
    }
  }
  if (data.slot_interval_minutes !== undefined && (data.slot_interval_minutes < 5 || data.slot_interval_minutes > 240)) {
    return 'Slot interval must be between 5 and 240 minutes';
  }
  if (data.slot_capacity !== undefined && data.slot_capacity !== 1) return 'Only one booking per start time is supported.';
  if (data.preparation_buffer_minutes !== undefined && ![0,5,10,15].includes(data.preparation_buffer_minutes)) return 'Preparation buffer must be 0, 5, 10 or 15 minutes.';
  for (const field of ['cancellation_hours', 'reschedule_hours', 'grace_period_minutes']) {
    if (data[field] !== undefined) {
      const value = Number(data[field]);
      if (!Number.isInteger(value) || value < 0) return `${field.replace(/_/g, ' ')} cannot be negative`;
      data[field] = value;
    }
  }
  if (data.studio_lat !== undefined) {
    data.studio_lat = Number(data.studio_lat);
    if (!Number.isFinite(data.studio_lat) || data.studio_lat < -90 || data.studio_lat > 90) return 'Invalid studio latitude';
  }
  if (data.studio_lng !== undefined) {
    data.studio_lng = Number(data.studio_lng);
    if (!Number.isFinite(data.studio_lng) || data.studio_lng < -180 || data.studio_lng > 180) return 'Invalid studio longitude';
  }

  if (data.business_hours !== undefined) {
    if (!data.business_hours || typeof data.business_hours !== 'object' || Array.isArray(data.business_hours)) {
      return 'business_hours must be an object';
    }
    const normalized = { ...DEFAULT_HOURS };
    for (const day of Object.keys(DEFAULT_HOURS)) {
      const source = data.business_hours[day] || DEFAULT_HOURS[day];
      const closed = Boolean(source.closed);
      const open = source.open || DEFAULT_HOURS[day].open;
      const close = source.close || DEFAULT_HOURS[day].close;
      if (!closed) {
        if (!isValidTime(open) || !isValidTime(close) || minutesFromTime(close) <= minutesFromTime(open)) {
          return `Invalid business hours for ${day}`;
        }
      }
      normalized[day] = { open, close, closed };
    }
    data.business_hours = normalized;
  }
  return null;
}

async function getOrCreate() {
  let settings = await StudioSettings.findByPk(1);
  if (!settings) settings = await StudioSettings.create({ id: 1, business_hours: DEFAULT_HOURS });
  return settings;
}




// Display the studio's actual bank/e-wallet-issued QR image (not a fake QR of a phone number).
router.get('/payment-qr', async (req, res, next) => {
  if (process.env.STORAGE_DRIVER === 'supabase') {
    try {
      const qr = await getCloudOfficialQr();

      if (!qr) {
        return res.status(404).json({
          error: 'The studio has not uploaded its official payment QR yet.'
        });
      }

      res.set('Cache-Control', 'no-store');
      res.set('X-Content-Type-Options', 'nosniff');

      return res.type(qr.mime).send(qr.buffer);

    } catch (error) {
      return next(error);
    }
  }

  const filename = getCurrentQrPath();
  if (!filename) return res.status(404).json({ error: 'The studio has not uploaded its official payment QR yet.' });
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.sendFile(filename, (err) => { if (err && !res.headersSent) next(err); });
});

router.post('/payment-qr', authenticate, requireAdmin, (req, res, next) => {
  studioQrUpload(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Payment QR image must be 5 MB or smaller.' : 'Could not upload payment QR.' });
      return next(err);
    }
    try {
      if (!req.file || !imageExtension(req.file.buffer)) return res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP image.' });
      await saveOfficialQr(req.file.buffer);
      await logActivity(req, 'SET_PAYMENT_QR', 'Updated official studio QR payment image', 'settings', '1');
      return res.json({ success: true });
    } catch (e) { return next(e); }
  });
});

// Public studio configuration. Payment QR numbers are intentionally public because
// authenticated clients use the same endpoint during checkout.
router.get('/', async (req, res, next) => {
  try {
    res.json({ settings: await getOrCreate() });
  } catch (err) { next(err); }
});

router.patch('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const data = pick(req.body);
    if (!Object.keys(data).length) return res.status(400).json({ error: 'No valid settings fields supplied' });
    const error = validate(data);
    if (error) return res.status(400).json({ error });
    await getOrCreate();
    const settings = await sequelize.transaction(async transaction => {
      const current = await StudioSettings.findByPk(1, { transaction, lock: transaction.LOCK.UPDATE });
      let prior = current.business_hours || {};
      if (typeof prior === 'string') prior = JSON.parse(prior);
      if (data.business_hours !== undefined || data.preparation_buffer_minutes !== undefined || data.daily_limit_enabled !== undefined) {
        const hours = { ...(data.business_hours || prior) };
        hours._preparation_buffer_minutes = data.preparation_buffer_minutes ?? prior._preparation_buffer_minutes ?? 5;
        hours._daily_limit_enabled = data.daily_limit_enabled ?? (prior._daily_limit_enabled !== false);
        if(prior._unpaid_expiry_started_at)hours._unpaid_expiry_started_at=prior._unpaid_expiry_started_at;
        data.business_hours = hours;
      }
      delete data.preparation_buffer_minutes;
      delete data.daily_limit_enabled;
      const before=current.toJSON(),after={...before,...data};
      if(schedulingRulesChanged(before,after)){
        const rows=await Appointment.findAll({where:{date:{[Op.gte]:dateKeyInTimeZone()},status:{[Op.in]:OCCUPYING_STATUSES}},attributes:['id','date','time','status','tracking_number','service_start_at','service_end_at'],include:[{model:Package,as:'package',attributes:['duration']}],transaction});
        const dates=[...new Set(rows.map(r=>r.date))];
        const overrides=dates.length?await Schedule.findAll({where:{date:{[Op.in]:dates}},transaction}):[];
        const error=settingsConflict(before,after,rows,overrides);if(error)throw Object.assign(new Error(error),{status:409});
      }
      await current.update(data, { transaction });
      return current;
    });
    await logActivity(
      req,
      'SETTINGS_UPDATE',
      `Updated studio settings: ${Object.keys(data).join(', ')}`,
      'settings',
      String(settings.id)
    );
    res.json({ settings });
  } catch (err) { next(err); }
});

module.exports = router;

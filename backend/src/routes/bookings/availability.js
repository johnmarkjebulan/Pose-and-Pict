const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const { Appointment } = require('../../models');
const { getDateAvailability, getMonthAvailability } = require('../../utils/availability');
const {sweepUnpaidBookings}=require('../../services/unpaidBookingLifecycle');

// Availability contains aggregate counts only; authentication prevents anonymous scraping.
router.get('/', authenticate, async (req, res, next) => {
  try {
    await sweepUnpaidBookings();
    if (req.query.date) {
      let excludeAppointmentId = req.user.role === 'admin' ? (req.query.exclude_appointment_id || null) : null;
      let packageId=req.query.package_id ?? null;
      if(req.query.exclude_appointment_id && req.user.role!=='admin') {
        if(req.user.role!=='client') return res.status(403).json({error:'Forbidden'});
        const owned=await Appointment.findByPk(req.query.exclude_appointment_id);
        if(!owned || owned.client_id!==req.user.id || !['confirmed','rescheduled'].includes(owned.status)) return res.status(403).json({error:'Appointment is not eligible for rescheduling.'});
        excludeAppointmentId=owned.id;
        packageId=owned.package_id;
      }
      return res.json({ availability: await getDateAvailability(req.query.date, { excludeAppointmentId, packageId }) });
    }
    if (req.query.month) {
      return res.json({ availability: await getMonthAvailability(req.query.month, { packageId: req.query.package_id ?? null }) });
    }
    return res.status(400).json({ error: 'Provide date=YYYY-MM-DD or month=YYYY-MM' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

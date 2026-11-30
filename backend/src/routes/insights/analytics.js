const router = require('express').Router();
const { Op } = require('sequelize');
const { Appointment, Payment, Package } = require('../../models');
const { authenticate, requireAdmin } = require('../../middleware/auth');
const { parseRange, summarize } = require('../../utils/analyticsRange');

router.get('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const range = parseRange(req.query.from, req.query.to);
    const period = { [Op.gte]: range.start, [Op.lt]: range.end };
    const [appointments, payments] = await Promise.all([
      Appointment.findAll({
        attributes: ['date', 'time', 'status', 'package_id'],
        where: { date: { [Op.between]: [range.from, range.to] } },
        include: [{ model: Package, as: 'package', attributes: ['name'] }],
      }),
      Payment.findAll({
        attributes: ['amount', 'status', 'verified_at', 'createdAt', 'appointment_id'],
        include: [{ model: Appointment, as: 'appointment', attributes: ['id','package_id'], required: false,
          include: [{ model: Package, as: 'package', attributes: ['name'], required: false }] }],
        where: { status: 'verified', [Op.or]: [{ verified_at: period }, { verified_at: null, createdAt: period }] },
      }),
    ]);
    res.json(summarize(range, appointments, payments));
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});
module.exports = router;

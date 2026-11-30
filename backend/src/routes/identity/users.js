const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User, sequelize, StudioSettings, Appointment, PhotoWorkflow } = require('../../models');
const {Op}=require('sequelize');
const {lockStudio,LIVE_STATUSES,problem}=require('../../utils/studioIntegrity');
const { authenticate, requireAdmin, requireStaffOrAdmin } = require('../../middleware/auth');

router.get('/', authenticate, requireStaffOrAdmin, async (req, res, next) => {
  try {
    const where = req.query.role ? { role: req.query.role } : {};
    const users = await User.findAll({ where, attributes: { exclude: ['password_hash'] }, order: [['created_at', 'DESC']] });
    res.json({ users });
  } catch (err) { next(err); }
});

router.post('/staff', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim().replace(/\s+/g, ' ').slice(0, 150);
    const email = String(req.body.email || '').trim().toLowerCase();
    const mobile = String(req.body.mobile || '').trim().slice(0, 20) || null;
    const password = String(req.body.password || '');
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return res.status(400).json({ error: 'Valid name, email, and password (8+ characters) are required' });
    if (await User.findOne({ where: { email } })) return res.status(409).json({ error: 'Email already registered' });
    const user = await User.create({ name, email, mobile, password_hash: await bcrypt.hash(password, 12), role: 'staff', is_active: true });
    const { password_hash: _, ...safe } = user.toJSON();
    res.status(201).json({ user: safe });
  } catch (err) { next(err); }
});

router.patch('/staff/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const staff = await User.findOne({ where: { id: req.params.id, role: 'staff' } });
    if (!staff) return res.status(404).json({ error: 'Staff account not found' });
    const changes = {};
    if (req.body.is_active !== undefined) {if(typeof req.body.is_active!=='boolean')throw problem('is_active must be a boolean.',400);changes.is_active=req.body.is_active;}
    if (req.body.name !== undefined) changes.name = String(req.body.name || '').trim().slice(0, 150);
    if (req.body.mobile !== undefined) changes.mobile = String(req.body.mobile || '').trim().slice(0, 20) || null;
    if (req.body.password) {
      if (String(req.body.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
      changes.password_hash = await bcrypt.hash(String(req.body.password), 12);
    }
    await sequelize.transaction(async transaction=>{
      await lockStudio(StudioSettings,transaction);
      const current=await User.findByPk(staff.id,{transaction,lock:transaction.LOCK.UPDATE});
      if(!current||current.role!=='staff')throw problem('Staff account not found',404);
      if(changes.is_active===false){
        const [active,assignments,processing]=await Promise.all([
          Appointment.count({where:{status:'now_serving',checked_in_by:staff.id},transaction}),
          PhotoWorkflow.count({where:{assigned_staff_id:staff.id},include:[{model:Appointment,as:'appointment',required:true,where:{status:{[Op.in]:LIVE_STATUSES}}}],transaction}),
          PhotoWorkflow.count({where:{last_updated_by:staff.id,stage:'photo_processing',released_at:null},transaction}),
        ]);
        if(active||assignments||processing)throw problem('Finish or reassign this operator’s active bookings and photo jobs before deactivating the account.');
      }
      await current.update(changes,{transaction});
    });
    await staff.reload();
    const { password_hash: _, ...safe } = staff.toJSON();
    res.json({ user: safe });
  } catch (err) { next(err); }
});

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    if (!['admin', 'staff'].includes(req.user.role) && req.user.id !== req.params.id) return res.status(403).json({ error: 'Forbidden' });
    const user = await User.findByPk(req.params.id, { attributes: { exclude: ['password_hash'] } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) { next(err); }
});
module.exports = router;

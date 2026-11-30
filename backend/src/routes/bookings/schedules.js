const router = require('express').Router();
const { sequelize, Schedule, Appointment, StudioSettings, Package } = require('../../models');
const { authenticate, requireAdmin } = require('../../middleware/auth');
const { Op } = require('sequelize');
const { isValidDateKey, isValidTime } = require('../../utils/dateTime');
const { logActivity } = require('../../utils/activityLog');
const { WHOLE_DAY, REMOVED_PREFIX, removedTime, OCCUPYING_STATUSES } = require('../../utils/availabilityCore');

// Same singleton lock as booking creation and rescheduling. Preserve slot overrides.
router.put('/whole-day', authenticate, requireAdmin, async (req,res,next) => {
  try {
    const { date, blocked } = req.body;
    if (!isValidDateKey(date) || typeof blocked !== 'boolean') return res.status(400).json({error:'Valid date and blocked flag required.'});
    await sequelize.transaction(async transaction => {
      const settings = await StudioSettings.findByPk(1,{transaction,lock:transaction.LOCK.UPDATE});
      if (!settings) {const e=new Error('Initialize studio settings first.');e.status=503;throw e;}
      if (blocked) {
        const count = await Appointment.count({where:{date,status:{[Op.in]:OCCUPYING_STATUSES}},transaction});
        if(count){const e=new Error(`Cannot block this date: ${count} existing booking(s). Resolve them first.`);e.status=409;throw e;}
        await Schedule.findOrCreate({where:{date,time:WHOLE_DAY},defaults:{blocked:true,max_capacity:1},transaction});
      } else await Schedule.destroy({where:{date,time:WHOLE_DAY},transaction});
    });
    await logActivity(req, blocked?'DAY_BLOCK':'DAY_UNBLOCK', `${date} ${blocked?'blocked':'reopened'}`, 'schedule', null);
    res.json({success:true});
  } catch(err){next(err);}
});

// Same singleton lock as booking creation; delete only the start, not the interval.
router.put('/slot-visibility', authenticate, requireAdmin, async (req,res,next) => {
  try {
    const {date,time,removed}=req.body;
    if(!isValidDateKey(date)||!isValidTime(time)||typeof removed!=='boolean')return res.status(400).json({error:'Valid date, time and removed flag required.'});
    await sequelize.transaction(async transaction=>{
      const lock=await StudioSettings.findByPk(1,{transaction,lock:transaction.LOCK.UPDATE});
      if(!lock){const e=new Error('Initialize studio settings first.');e.status=503;throw e;}
      const where={date,time:REMOVED_PREFIX+time};
      if(removed){
        const count=await Appointment.count({where:{date,time,status:{[Op.in]:OCCUPYING_STATUSES}},transaction});
        if(count){const e=new Error('This start time has an existing booking. Resolve it before removing the slot.');e.status=409;throw e;}
        await Schedule.findOrCreate({where,defaults:{blocked:true,max_capacity:1},transaction});
      }else await Schedule.destroy({where,transaction});
    });
    await logActivity(req,removed?'SLOT_REMOVE':'SLOT_RESTORE',date+' '+time,'schedule',null);
    res.json({success:true});
  }catch(err){next(err);}
});

const {lockStudio,problem,LIVE_STATUSES,blockConflict,resetConflict}=require('../../utils/studioIntegrity');
async function reservations(date,transaction){return Appointment.findAll({where:{date,status:{[Op.in]:LIVE_STATUSES}},include:[{model:Package,as:'package',attributes:['duration']}],transaction});}
const ACTIVE_BOOKING_STATUSES = { [Op.notIn]: ['cancelled', 'rejected', 'no_show'] };

async function withBooked(schedule) {
  const booked = await Appointment.count({
    where: { date: schedule.date, time: schedule.time, status: ACTIVE_BOOKING_STATUSES },
  });
  return { ...schedule.toJSON(), booked };
}

// Schedule records are date-specific overrides. Default hours/capacity live in Settings.
router.get('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const where = req.query.date ? { date: req.query.date } : {};
    const rows = await Schedule.findAll({ where, order: [['date', 'ASC'], ['time', 'ASC']] });
    res.json({ schedules: await Promise.all(rows.map(withBooked)) });
  } catch (err) { next(err); }
});

router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { date, time } = req.body;
    const maxCapacity = Number(req.body.max_capacity ?? 3);
    const blocked = Boolean(req.body.blocked);
    if (!isValidDateKey(date) || !isValidTime(time)) return res.status(400).json({ error: 'Valid date and time are required' });
    if (!Number.isInteger(maxCapacity) || maxCapacity < 1) return res.status(400).json({ error: 'max_capacity must be at least 1' });
    const schedule=await sequelize.transaction(async transaction=>{
      const settings=await lockStudio(StudioSettings,transaction);
      const existing=await Schedule.findOne({where:{date,time},transaction});
      if(existing)throw problem('A schedule override already exists for this date and time');
      if(blocked){const error=blockConflict(date,time,settings,await reservations(date,transaction));if(error)throw problem(error);}
      return Schedule.create({date,time,max_capacity:maxCapacity,blocked},{transaction});
    });
    await logActivity(req, 'SCHEDULE_OVERRIDE_CREATE', `${date} ${time} capacity ${maxCapacity}${blocked ? ' blocked' : ''}`, 'schedule', schedule.id);
    res.status(201).json({ schedule: await withBooked(schedule) });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const schedule=await sequelize.transaction(async transaction=>{
    const settings=await lockStudio(StudioSettings,transaction);
    const schedule = await Schedule.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!schedule) throw problem('Schedule override not found',404);
    if (schedule.time === WHOLE_DAY) throw problem('Use the whole-day control.',400);
    if (removedTime(schedule.time)) throw problem('Use the slot visibility control.',400);
    const updates = {};
    if (req.body.max_capacity !== undefined) {
      const value = Number(req.body.max_capacity);
      if (!Number.isInteger(value) || value < 1) throw problem('max_capacity must be at least 1',400);
      const booked = await Appointment.count({ where: { date: schedule.date, time: schedule.time, status: ACTIVE_BOOKING_STATUSES },transaction });
      if (!req.body.blocked && value < booked) throw problem(`Capacity cannot be lower than ${booked} existing booking(s)`,409);
      updates.max_capacity = value;
    }
    if (req.body.blocked !== undefined) updates.blocked = Boolean(req.body.blocked);
    if (!Object.keys(updates).length) throw problem('No valid schedule changes supplied',400);
    if(updates.blocked===true&&!schedule.blocked){const error=blockConflict(schedule.date,schedule.time,settings,await reservations(schedule.date,transaction));if(error)throw problem(error);}
    await schedule.update(updates,{transaction});
    return schedule;
    });
    await logActivity(req, 'SCHEDULE_OVERRIDE_UPDATE', `${schedule.date} ${schedule.time} override updated`, 'schedule', schedule.id);
    res.json({ schedule: await withBooked(schedule) });
  } catch (err) { next(err); }
});

router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const description=await sequelize.transaction(async transaction=>{
    const settings=await lockStudio(StudioSettings,transaction);
    const schedule = await Schedule.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!schedule) throw problem('Schedule override not found',404);
    if (schedule.time === WHOLE_DAY) throw problem('Use the whole-day control.',400);
    if (removedTime(schedule.time)) throw problem('Use the slot visibility control.',400);
    const description = `${schedule.date} ${schedule.time} override removed`;
    if(!schedule.blocked){const error=resetConflict(schedule.date,schedule.time,settings,await reservations(schedule.date,transaction));if(error)throw problem(error);}
    await schedule.destroy({transaction});
    return description;
    });
    await logActivity(req, 'SCHEDULE_OVERRIDE_DELETE', description, 'schedule', req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;

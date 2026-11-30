const router = require('express').Router();
const { Op, Transaction } = require('sequelize');
const {
  sequelize,
  Appointment,
  BookingScan,
  PhotoWorkflow,
  Package,
  Addon,
  User,
  Notification,
  ActivityLog,
  StudioSettings,
  Schedule,
} = require('../../models');
const { authenticate, requireAdmin, requireStaffOrAdmin } = require('../../middleware/auth');
const { parseBookingQR, withClientQR, checkInError, sessionStartError } = require('../../utils/bookingQr');
const { arrivalError, earlyStartError, identityError, staffActionError } = require('../../utils/sessionSecurity');
const { nextEligibleBooking, validDuration } = require('../../utils/schedulingPolicy');
const { scheduledTime } = require('../../utils/sessionSecurity');
const { earlySessionError } = require('../../utils/earlyStartPolicy');
const { preparationState, preparationDecision } = require('../../utils/preparationPolicy');
const { requestError, newScheduleError, cleanReason, requestRecord, decisionRecord } = require('../../utils/reschedulePolicy');
const { normalizeSettings } = require('../../utils/availabilityCore');
const { notifyAdmins } = require('../../utils/notifyAdmins');
const { dateKeyInTimeZone, hoursUntilAppointment, isValidDateKey } = require('../../utils/dateTime');
const { getDateAvailability, assertSlotAvailable } = require('../../utils/availability');
const { canAdminTransition, canClientRequest } = require('../../utils/appointmentState');
const { noShowError } = require('../../utils/studioIntegrity');
const { canAssignStaff, overlappingAssignment, RESERVED } = require('../../utils/staffAssignment');
const { autoCompleteDueSessions } = require('../../services/appointmentLifecycle');
const {sweepUnpaidBookings,paymentRows,clientDeadlineMap}=require('../../services/unpaidBookingLifecycle');
const {lateSessionError,pendingProof}=require('../../utils/studioReliability');
const {paymentProtection,REVIEW}=require('../../utils/finalBookingPolicy');
const { PROCESSING, RELEASED, releaseError } = require('../../utils/photoReleasePolicy');
const { workload, handoffError, startWorkloadError, releaseWorkloadError } = require('../../utils/operatorWorkload');

async function generateTracking(transaction) {
  const year = Number(dateKeyInTimeZone().slice(0, 4));
  const prefix = `SP-${year}-`;
  const latest = await Appointment.findOne({
    where: { tracking_number: { [Op.like]: `${prefix}%` } },
    // Sort by length first to retain numeric order after SP-YYYY-9999.
    order: [[sequelize.fn('CHAR_LENGTH',sequelize.col('tracking_number')), 'DESC'], ['tracking_number', 'DESC']],
    attributes: ['tracking_number'],
    transaction,
    lock: transaction?.LOCK?.UPDATE,
  });
  const lastNumber = latest ? Number.parseInt(latest.tracking_number.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(lastNumber + 1).padStart(4, '0')}`;
}

async function generateQueueNumber(date, transaction) {
  const maxQueue = await Appointment.max('queue_number', { where: { date }, transaction });
  return (Number(maxQueue) || 0) + 1;
}

async function notify(userId, title, message, type, relatedId, relatedType) {
  try {
    await Notification.create({
      user_id: userId,
      title,
      message,
      type,
      read: false,
      related_id: relatedId,
      related_type: relatedType,
    });
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }
}

async function logActivity(req, action, description, appointmentId) {
  try {
    await ActivityLog.create({
      user_id: req.user.id,
      user_name: req.user.name,
      action,
      description,
      entity_type: 'appointment',
      entity_id: appointmentId,
      ip_address: req.ip,
    });
  } catch (err) {
    console.error('Activity log creation failed:', err.message);
  }
}

const appointmentInclude = [
  { model: Package, as: 'package', attributes: ['id', 'name', 'duration', 'price', 'max_people'] },
  { model: User, as: 'client', attributes: ['id', 'name', 'email', 'mobile'] },
  { model: PhotoWorkflow, as: 'photoWorkflow', attributes: ['appointment_id', 'assigned_staff_id', 'stage', 'released_at', 'last_updated_by'],
    include: [{ model: User, as: 'photographer', attributes: ['id', 'name', 'is_active'] }] },
];

async function clientPayloads(rows,role){
  const payloads=rows.map(a=>withClientQR(a,role));
  if(role!=='client')return payloads;
  // Enrich the response without turning a committed booking into an apparent failure.
  try{const deadlines=await clientDeadlineMap(rows),now=new Date().toISOString();return payloads.map(a=>({...a,payment_deadline_at:deadlines.get(a.id)||null,server_now:now}));}
  catch(error){console.error('Payment deadline lookup failed:',error.message);return payloads;}
}
async function appointmentPayload(row,role){return (await clientPayloads([row],role))[0];}
// GET /api/appointments — admin: all; client: own
router.get('/', authenticate, async (req, res, next) => {
  try {
    await autoCompleteDueSessions();
    await sweepUnpaidBookings();
    const where = ['admin', 'staff'].includes(req.user.role) ? {} : { client_id: req.user.id };
    if (req.query.date) where.date = req.query.date;
    if (req.query.status) where.status = req.query.status;
    const appointments = await Appointment.findAll({
      where,
      include: appointmentInclude,
      order: [['date', 'DESC'], ['time', 'ASC']],
    });
    res.json({ appointments: await clientPayloads(appointments, req.user.role) });
  } catch (err) { next(err); }
});

// GET /api/appointments/tracking/:tn — QR scanner lookup
router.get('/tracking/:tn', authenticate, requireStaffOrAdmin, async (req, res, next) => {
  try {
    await autoCompleteDueSessions();
    const appt = await Appointment.findOne({
      where: { tracking_number: req.params.tn },
      include: appointmentInclude,
    });
    if (!appt) return res.status(404).json({ error: 'Tracking number not found' });
    res.json({ appointment: await appointmentPayload(appt, req.user.role) });
  } catch (err) { next(err); }
});

// GET /api/appointments/queue/today — today roster + live queue
router.get('/queue/today', authenticate, requireAdmin, async (req, res, next) => {
  try {
    await autoCompleteDueSessions();
    const today = dateKeyInTimeZone();
    const queue = await Appointment.findAll({
      where: {
        date: today,
        status: { [Op.in]: ['confirmed', 'rescheduled', 'checked_in', 'waiting', 'now_serving', 'completed'] },
      },
      include: appointmentInclude,
      order: [
        [sequelize.literal("CASE WHEN status = 'now_serving' THEN 0 WHEN queue_number IS NOT NULL THEN 1 ELSE 2 END"), 'ASC'],
        ['queue_number', 'ASC'],
        ['time', 'ASC'],
      ],
    });
    res.json({ queue, date: today });
  } catch (err) { next(err); }
});

// POST /api/appointments/scan — staff/admin validates a signed QR or manually finds a booking.
// Scanning only LOOKS UP. It never changes a booking status.
router.post('/scan', authenticate, requireStaffOrAdmin, async (req, res, next) => {
  try {
    const hasQr = typeof req.body?.qr_payload === 'string';
    let lookup;
    if (hasQr) {
      lookup = parseBookingQR(req.body.qr_payload);
      if (!lookup) return res.status(400).json({ error: 'Invalid or modified booking QR. Ask client to reopen their booking.' });
    } else {
      const tracking = String(req.body?.tracking_number || '').trim().toUpperCase();
      if (!/^SP-\d{4}-\d+$/.test(tracking)) return res.status(400).json({ error: 'Enter a valid booking tracking number.' });
      lookup = { tracking_number: tracking };
    }
    await autoCompleteDueSessions();
    const appt = await Appointment.findOne({ where: lookup, include: appointmentInclude });
    if (!appt) return res.status(404).json({ error: 'Booking not found.' });
    await BookingScan.create({ appointment_id: appt.id, actor_id: req.user.id, method: hasQr ? 'qr' : 'manual', event: 'scanned' });
    res.json({ appointment: appt, method: hasQr ? 'qr' : 'manual' });
  } catch (err) { next(err); }
});

// GET /api/appointments/:id/scan-history — inspect operator, timestamp and result.
router.get('/:id/scan-history', authenticate, requireStaffOrAdmin, async (req, res, next) => {
  try {
    const appt = await Appointment.findByPk(req.params.id, { attributes: ['id'] });
    if (!appt) return res.status(404).json({ error: 'Booking not found.' });
    const scans = await BookingScan.findAll({ where: { appointment_id: appt.id },
      include: [{ model: User, as: 'actor', attributes: ['id', 'name', 'role'] }],
      order: [['created_at', 'DESC']], limit: 30 });
    res.json({ scans });
  } catch (err) { next(err); }
});

// Serialize live queue mutations using the existing singleton settings row.
async function lockQueue(transaction) {
  const row = await StudioSettings.findByPk(1, { transaction, lock: transaction.LOCK.UPDATE });
  if (!row) { const e = new Error('Studio settings must be initialized first.'); e.status = 503; throw e; }
}
function conflict(message) { const e = new Error(message); e.status = 409; return e; }
async function checkIn(req, res, next) {
  try {
    const result = await sequelize.transaction(async transaction => {
      await lockQueue(transaction);
      const appt = await Appointment.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!appt) { const e = new Error('Booking not found.'); e.status = 404; throw e; }
      const error =
        checkInError(appt, dateKeyInTimeZone()) ||
        arrivalError(appt, req.user.role) ||
        identityError(req.body?.identity_verified);
      if (error) throw conflict(error);
      const now = new Date();
      const queue = await generateQueueNumber(appt.date, transaction);
      await appt.update({ status: 'waiting', queue_number: queue, checked_in_at: now, queue_entry_at: now, checked_in_by: req.user.id }, { transaction });
      return appt;
    });
    await notify(result.client_id, 'Checked In', `You are checked in for ${result.tracking_number}. Queue #${result.queue_number}.`, 'queue', result.id, 'appointment');
    await logActivity(req, 'CHECKED_IN', `Checked in ${result.tracking_number} (queue #${result.queue_number}); operator confirmed client identity and presence`, result.id);
    res.json({ appointment: await Appointment.findByPk(result.id, { include: appointmentInclude }) });
  } catch (err) { next(err); }
}
router.post('/:id/check-in', authenticate, requireStaffOrAdmin, checkIn);

// Staff assignment uses the existing photo_workflows table only as assignment storage.
// No editing stages or gallery data are exposed or changed.
router.get('/:id/staff-availability', authenticate, requireAdmin, async (req,res,next) => {
  try {
    const target=await Appointment.findByPk(req.params.id,{include:appointmentInclude});
    if(!target) return res.status(404).json({error:'Appointment not found.'});
    const [staff,assignments,actual]=await Promise.all([User.findAll({where:{role:{[Op.in]:['admin','staff']},is_active:true},attributes:['id','name','role']}),PhotoWorkflow.findAll({where:{assigned_staff_id:{[Op.ne]:null}},include:[{model:Appointment,as:'appointment',required:true,where:{status:{[Op.in]:RESERVED}},include:[{model:Package,as:'package',attributes:['duration']}]}]}),Appointment.findAll({where:{status:'now_serving'},include:[{model:Package,as:'package',attributes:['duration']}]})]);
    const result=staff.map(s=>{const clash=overlappingAssignment(target,[...assignments.filter(a=>a.assigned_staff_id===s.id).map(a=>a.appointment),...actual.filter(a=>a.checked_in_by===s.id)]);return {id:s.id,name:s.name,role:s.role,availability:clash?(clash.status==='now_serving'?'In session (conflict)':'Assigned (conflict)'):'Available for this slot',available:!clash};});
    res.json({staff:result});
  }catch(err){next(err);}
});

router.patch('/:id/assigned-staff', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const staffId = req.body.staff_id;
    if (staffId !== null && (typeof staffId !== 'string' || !/^[0-9a-f-]{36}$/i.test(staffId))) {
      return res.status(400).json({ error: 'Select a valid operator account, or choose Unassigned.' });
    }
    const result = await sequelize.transaction(async transaction => {
      await lockQueue(transaction);
      const appt = await Appointment.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!appt) { const e = new Error('Appointment not found.'); e.status = 404; throw e; }
      if (!canAssignStaff(appt.status)) throw conflict('Operators can be assigned only before a confirmed session starts.');
      const workflow = await PhotoWorkflow.findByPk(appt.id, { transaction, lock: transaction.LOCK.UPDATE });
      const previousId = workflow?.assigned_staff_id || null;
      if (staffId === previousId) return { appt, changed: false };
      let staff = null;
      if (staffId) {
        staff = await User.findOne({ where: { id: staffId, role: { [Op.in]: ['admin', 'staff'] }, is_active: true }, transaction, lock: transaction.LOCK.UPDATE });
        if (!staff) throw conflict('Choose an active Admin or Staff account.');
        const assignments = await PhotoWorkflow.findAll({ where: { assigned_staff_id: staffId, appointment_id: { [Op.ne]: appt.id } },
          include: [{ model: Appointment, as: 'appointment', required: true, where: { status: { [Op.in]: RESERVED } },
            include: [{ model: Package, as: 'package', attributes: ['duration'] }] }], transaction });
        const pkg = await Package.findByPk(appt.package_id, { attributes: ['duration'], transaction });
        const actual = await Appointment.findAll({ where: { status: 'now_serving', checked_in_by: staffId }, include: [{ model: Package, as: 'package', attributes: ['duration'] }], transaction });
        const clash = overlappingAssignment({ ...appt.toJSON(), package: pkg }, [...assignments.map(row => row.appointment), ...actual]);
        if (clash) throw conflict(`${staff.name} is already assigned to overlapping booking ${clash.tracking_number}.`);
      }
      if (workflow) await workflow.update({ assigned_staff_id: staffId, last_updated_by: req.user.id }, { transaction });
      else if (staffId) await PhotoWorkflow.create({ appointment_id: appt.id, assigned_staff_id: staffId, last_updated_by: req.user.id }, { transaction });
      if (previousId) await Notification.create({ user_id: previousId, title: 'Session Assignment Removed', message: `You are no longer assigned to ${appt.tracking_number}.`, type: 'booking', related_id: appt.id, related_type: 'appointment' }, { transaction });
      if (staff) await Notification.create({ user_id: staff.id, title: 'New Session Assignment', message: `You are assigned to ${appt.tracking_number} on ${appt.date} at ${appt.time}.`, type: 'booking', related_id: appt.id, related_type: 'appointment' }, { transaction });
      return { appt, changed: true, staff };
    });
    if (result.changed) await logActivity(req, 'STAFF_ASSIGNMENT', `${result.appt.tracking_number}: ${result.staff?.name || 'Unassigned'}`, result.appt.id);
    res.json({ appointment: await Appointment.findByPk(result.appt.id, { include: appointmentInclude }) });
  } catch (err) { next(err); }
});


// POST /api/appointments/:id/session/start — explicit operator confirmation.
// Shared operator workload helpers and routes are separate from staff assignment.
// Workload uses only live sessions, pending processing, and today's future assignments.
async function liveOperators(transaction) {
 return Appointment.findAll({where:{status:'now_serving'},attributes:['id','checked_in_by'],transaction});
}
async function processingJobs(transaction,actor=null){
 return PhotoWorkflow.findAll({where:{stage:PROCESSING,released_at:null,...(actor?{last_updated_by:actor}:{})},attributes:['appointment_id','last_updated_by'],include:[{model:Appointment,as:'appointment',required:true,attributes:['id'],where:{status:'completed'}}],transaction});
}
router.get('/operators/workload',authenticate,requireStaffOrAdmin,async(req,res,next)=>{
 try{
  const [users,active,processing,assigned]=await Promise.all([
   User.findAll({where:{role:{[Op.in]:['admin','staff']},is_active:true},attributes:['id','name','role']}),
   liveOperators(),processingJobs(),
   PhotoWorkflow.findAll({attributes:['assigned_staff_id'],where:{assigned_staff_id:{[Op.ne]:null}},include:[{model:Appointment,as:'appointment',required:true,attributes:['id'],where:{date:dateKeyInTimeZone(),status:{[Op.in]:['confirmed','rescheduled','waiting','checked_in']}}}]})
  ]);
  res.set('Cache-Control','no-store');res.json({operators:workload(users,active,processing,assigned),unassigned:processing.filter(w=>!users.some(u=>u.id===w.last_updated_by)).length,pending:processing.length});
 }catch(err){next(err);}
});
router.patch('/:id/photos/operator',authenticate,requireStaffOrAdmin,async(req,res,next)=>{
 try{
  const requested=req.body?.operator_id,expectedOwner=req.body?.expected_owner;
  const valid=v=>v===null||(typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v));
  if(!valid(requested)||!valid(expectedOwner)||req.body?.handoff_confirmed!==true)return res.status(400).json({error:'Confirm a valid processing assignment.'});
  const result=await sequelize.transaction(async transaction=>{
   await lockQueue(transaction);
   const appointment=await Appointment.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
   if(!appointment){const e=new Error('Booking not found.');e.status=404;throw e;}
   const workflow=await PhotoWorkflow.findByPk(appointment.id,{transaction,lock:transaction.LOCK.UPDATE});
   const target=requested?await User.findByPk(requested,{transaction,lock:transaction.LOCK.UPDATE}):null;
   const active=await liveOperators(transaction);
   const error=handoffError({appointment,workflow,user:req.user,target,requested,active,expectedOwner});
   if(error)throw conflict(error);
   const changed=(workflow.last_updated_by||null)!==requested;
   if(changed){await workflow.update({last_updated_by:requested},{transaction});}
   return {appointment,changed,target};
  });
  if(result.changed)await logActivity(req,'PHOTO_PROCESSING_HANDOFF',result.appointment.tracking_number+': processing operator '+(result.target?.name||'unassigned'),result.appointment.id);
  res.json({appointment:await Appointment.findByPk(result.appointment.id,{include:appointmentInclude})});
 }catch(err){next(err);}
});

// Session start implementation.
// Row lock prevents double-start from simultaneous Admin/Staff devices.
async function recentCompleted(transaction) {
  return Appointment.findAll({where:{status:'completed',service_end_at:{[Op.gte]:new Date(Date.now()-15*60000)}},attributes:['id','status','service_end_at'],transaction,...(transaction?{lock:transaction.LOCK.UPDATE}:{})});
}
router.get('/preparation/status', authenticate, requireStaffOrAdmin, async(req,res,next)=>{
  try {
    const settings=normalizeSettings(await StudioSettings.findByPk(1));
    const [rows,ongoing]=await Promise.all([recentCompleted(),Appointment.count({where:{status:'now_serving'}})]);
    const now=Date.now();const state=preparationState(rows,settings,now);
    res.set('Cache-Control','no-store');res.json({preparation:{...state,token:req.user.role==='admin'?state.token:null,serverNow:now,ongoing:ongoing>0}});
  }catch(err){next(err);}
});
async function startSession(req, res, next) {
  let usedEarlyStart = false;
  let usedPreparationOverride = false;
  try {
    await autoCompleteDueSessions();
    const result = await sequelize.transaction(async (transaction) => {
      await lockQueue(transaction);
      const appt = await Appointment.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!appt) { const e = new Error('Booking not found.'); e.status = 404; throw e; }
      const earlyRequested = req.body?.early_start === true;
      const preparationToken=req.body?.preparation_override_token ?? null;
      if(preparationToken!==null && (req.user.role!=='admin' || typeof preparationToken!=='string' || preparationToken.length>180)){const e=new Error('Only an Admin may explicitly override preparation.');e.status=403;throw e;}
      if (earlyRequested && req.user.role !== 'admin') { const e = new Error('Only an Admin may start early.'); e.status = 403; throw e; }
      const error = sessionStartError(appt, dateKeyInTimeZone()) ||
        (earlyRequested ? null : earlyStartError(appt));
      if (error) { const e = new Error(error); e.status = 409; throw e; }
      if (req.user.role === "staff") {
        const workflow = await PhotoWorkflow.findByPk(
          appt.id,
          { transaction, lock: transaction.LOCK.UPDATE }
        );

        const staffError = staffActionError(
          req.user,
          workflow?.assigned_staff_id
        );

        if (staffError) {
          const e = new Error(staffError);
          e.status = 403;
          throw e;
        }
      }

      const active = await Appointment.findOne({ where: { status: 'now_serving' }, transaction, lock: transaction.LOCK.UPDATE });
      if (active) throw conflict('Complete the current session before starting another.');
      const workloadError=startWorkloadError(await processingJobs(transaction,req.user.id));
      if(workloadError)throw conflict(workloadError);
      const waitingRows = await Appointment.findAll({ where: { date: appt.date, status: { [Op.in]: ['waiting','checked_in'] } }, transaction, lock: transaction.LOCK.UPDATE });
      const first = nextEligibleBooking(waitingRows);
      if (first && first.id !== appt.id) throw conflict('Start the next eligible client by appointment schedule and arrival order first.');
      const pkg = await Package.findByPk(appt.package_id, { transaction, attributes: ['duration'] });
      if (!validDuration(pkg?.duration)) throw conflict('Package duration is unavailable.');
      const durationMinutes = Number(pkg.duration);
      // Same singleton queue lock as bookings and rescheduling. Do not change booked time.
      const settings = normalizeSettings(await StudioSettings.findByPk(1, { transaction }));
      const reservations = await Appointment.findAll({ where: { [Op.or]: [{date:appt.date},{status:'completed',service_end_at:{[Op.gte]:new Date(Date.now()-15*60000)}}] }, transaction, lock:transaction.LOCK.UPDATE });
      const overrides = await Schedule.findAll({ where:{date:appt.date},transaction,lock:transaction.LOCK.UPDATE });
      const completed=await recentCompleted(transaction);
      const startedAt = new Date();
      const prep=preparationDecision(completed,settings,startedAt.getTime(),req.user.role,preparationToken);
      if(prep.error)throw conflict(prep.error);
      usedPreparationOverride=prep.overridden;
      if (startedAt.getTime() < scheduledTime(appt)) {
        const earlyError = earlySessionError({appointment:appt,role:req.user.role,requested:earlyRequested,now:startedAt.getTime(),duration:durationMinutes,settings,reservations,overrides,preparationToken});
        if (earlyError) throw conflict(earlyError);
        usedEarlyStart = true;
      } else {
        const packages=await Package.findAll({where:{id:{[Op.in]:[...new Set(reservations.map(r=>r.package_id).filter(Boolean))]}},attributes:['id','duration'],transaction});
        const durations=new Map(packages.map(p=>[p.id,p.duration]));
        const plain=reservations.map(r=>({...r.toJSON(),package:{duration:durations.get(r.package_id)}}));
        const lateError=lateSessionError({appointment:appt,now:startedAt.getTime(),duration:durationMinutes,settings,reservations:plain,overrides});
        if(lateError)throw conflict(lateError);
      }
      const finalError = sessionStartError(appt,dateKeyInTimeZone(startedAt));
      if (finalError) throw conflict(finalError);
      const next = nextEligibleBooking(waitingRows,startedAt.getTime());
      if (next && next.id !== appt.id) throw conflict('Start the next eligible client first.');
      const queue = appt.queue_number || await generateQueueNumber(appt.date, transaction);
      await appt.update({
        status: 'now_serving', queue_number: queue,
        checked_in_at: appt.checked_in_at || startedAt,
        queue_entry_at: appt.queue_entry_at || startedAt,
        checked_in_by: req.user.id,
        service_start_at: startedAt,
        service_end_at: new Date(startedAt.getTime() + durationMinutes * 60 * 1000),
      }, { transaction });
      await BookingScan.create({ appointment_id: appt.id, actor_id: req.user.id,
        method: req.body?.method === 'manual' ? 'manual' : 'qr', event: 'session_started' }, { transaction });
      return appt;
    });
    await notify(result.client_id, 'Ongoing Session', `Your photo session ${result.tracking_number} has started.`, 'booking', result.id, 'appointment');
    await notifyAdmins('Photo Session Started', `${req.user.name || 'A team member'} started ${result.tracking_number}.`, 'booking', result.id, 'appointment');
    await logActivity(req, 'SESSION_STARTED', `Started photography session ${result.tracking_number}${usedEarlyStart ? ' (Admin early-start override)' : ''}${usedPreparationOverride ? ' (Admin confirmed preparation complete)' : ''}`, result.id);
    res.json({ appointment: await Appointment.findByPk(result.id, { include: appointmentInclude }) });
  } catch (err) { next(err); }
}
router.post('/:id/session/start', authenticate, requireStaffOrAdmin, startSession);

// POST /api/appointments/:id/session/complete — operator finishes early, if needed.
async function completePhotography(req, res, next) {
  try {
    const result = await sequelize.transaction(async (transaction) => {
      await lockQueue(transaction);
      const appt = await Appointment.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!appt) { const e = new Error('Booking not found.'); e.status = 404; throw e; }
      if (appt.status !== 'now_serving') { const e = new Error('Only an ongoing photo session can be completed.'); e.status = 409; throw e; }
      if (req.user.role === "staff") {
        const workflow = await PhotoWorkflow.findByPk(
          appt.id,
          { transaction, lock: transaction.LOCK.UPDATE }
        );

        const staffError = staffActionError(
          req.user,
          workflow?.assigned_staff_id
        );

        if (staffError) {
          const e = new Error(staffError);
          e.status = 403;
          throw e;
        }
      }

      const workflow = await PhotoWorkflow.findByPk(appt.id, { transaction, lock: transaction.LOCK.UPDATE });
      const fields = { stage: PROCESSING, ready_at: null, released_at: null, last_updated_by: req.user.id };
      if (workflow) await workflow.update(fields, { transaction });
      else await PhotoWorkflow.create({ appointment_id: appt.id, ...fields }, { transaction });
      await appt.update({ status: 'completed', service_end_at: new Date() }, { transaction });
      await BookingScan.create({ appointment_id: appt.id, actor_id: req.user.id,
        method: req.body?.method === 'manual' ? 'manual' : 'qr', event: 'session_completed' }, { transaction });
      return appt;
    });
    await notify(result.client_id, 'Preparing Your Photos', `Photography for ${result.tracking_number} is complete. Our team is preparing your selected photos.`, 'booking', result.id, 'appointment');
    await logActivity(req, 'SESSION_COMPLETED', `Completed photography session ${result.tracking_number}`, result.id);
    res.json({ appointment: await Appointment.findByPk(result.id, { include: appointmentInclude }) });
  } catch (err) { next(err); }
}
router.post('/:id/session/complete', authenticate, requireStaffOrAdmin, completePhotography);

// Photo release is independent of studio scheduling and can only occur once.
router.post('/:id/photos/release', authenticate, requireStaffOrAdmin, async (req,res,next)=>{
  try {
    const result=await sequelize.transaction(async transaction=>{
      await lockQueue(transaction);
      const appt=await Appointment.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
      if(!appt){const e=new Error('Booking not found.');e.status=404;throw e;}
      const workflow=await PhotoWorkflow.findByPk(appt.id,{transaction,lock:transaction.LOCK.UPDATE});
      const error=releaseError(appt,workflow,req.user,req.body?.received_confirmed);
      if(error)throw conflict(error);
      const busyError=releaseWorkloadError(await liveOperators(transaction),req.user.id);
      if(busyError)throw conflict(busyError);
      const at=new Date();
      await workflow.update({stage:RELEASED,released_at:at,last_updated_by:req.user.id},{transaction});
      return appt;
    });
    await notify(result.client_id,'Photos Released',`Your photos for ${result.tracking_number} have been released. Thank you for visiting!`,'booking',result.id,'appointment');
    await logActivity(req,'PHOTOS_RELEASED',`Confirmed photo release for ${result.tracking_number}`,result.id);
    res.json({appointment:await Appointment.findByPk(result.id,{include:appointmentInclude})});
  }catch(err){next(err);}
});

// GET /api/appointments/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    await autoCompleteDueSessions();
    await sweepUnpaidBookings();
    const appt = await Appointment.findByPk(req.params.id, { include: appointmentInclude });
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });
    if (!['admin', 'staff'].includes(req.user.role) && appt.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json({ appointment: await appointmentPayload(appt, req.user.role) });
  } catch (err) { next(err); }
});

// POST /api/appointments — clients create bookings
router.post('/', authenticate, async (req, res, next) => {
  if (req.user.role !== 'client') return res.status(403).json({ error: 'Client account required to create a booking' });

  try {
    const { package_id, date, time, num_people = 1, special_requests = null } = req.body;
    const addonIds = [...new Set(Array.isArray(req.body.addon_ids) ? req.body.addon_ids : [])];
    if (!package_id || !date || !time) {
      return res.status(400).json({ error: 'package_id, date, and time are required' });
    }
    if (!isValidDateKey(date)) return res.status(400).json({ error: 'Invalid appointment date' });

    await sweepUnpaidBookings();
    const created = await sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await lockQueue(transaction);
        const pkg = await Package.findByPk(package_id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!pkg || !pkg.active) {
          const err = new Error('Package not found or inactive');
          err.status = 404;
          throw err;
        }

        const people = Number(num_people);
        if (!Number.isInteger(people) || people < 1 || people > Number(pkg.max_people)) {
          const err = new Error(`Number of people must be between 1 and ${pkg.max_people}`);
          err.status = 400;
          throw err;
        }

        const addons = addonIds.length
          ? await Addon.findAll({ where: { id: addonIds, active: true }, transaction })
          : [];
        if (addons.length !== addonIds.length) {
          const err = new Error('One or more selected add-ons are invalid or inactive');
          err.status = 400;
          throw err;
        }

        const availability = await getDateAvailability(date, { transaction, packageId: package_id });
        assertSlotAvailable(availability, time);

        const addonTotal = addons.reduce((sum, addon) => sum + Number(addon.price), 0);
        const totalPrice = Number(pkg.price) + addonTotal;
        const tracking = await generateTracking(transaction);

        return Appointment.create({
          client_id: req.user.id,
          package_id,
          date,
          time,
          num_people: people,
          special_requests: typeof special_requests === 'string' ? special_requests.trim().slice(0, 2000) : null,
          addon_ids: addonIds,
          tracking_number: tracking,
          total_price: totalPrice,
          down_payment: 0,
          remaining_balance: totalPrice,
          amount_paid: 0,
          payment_status: 'payment_required',
          status: 'pending',
        }, { transaction });
      },
    );

    await notify(req.user.id, 'Booking Submitted', `Your booking ${created.tracking_number} has been submitted.`, 'booking', created.id, 'appointment');
    await notifyAdmins('New Booking', `${req.user.name || 'A client'} submitted booking ${created.tracking_number}.`, 'booking', created.id, 'appointment');
    await logActivity(req, 'APPOINTMENT_CREATE', `Created ${created.tracking_number}`, created.id);
    const appt = await Appointment.findByPk(created.id, { include: appointmentInclude });
    // Booking details and QR check-in are available in the client portal.
    res.status(201).json({ appointment: await appointmentPayload(appt, req.user.role) });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') err.status = 409;
    next(err);
  }
});

// PATCH /api/appointments/:id — controlled client requests and admin transitions
router.patch('/:id', authenticate, async (req, res, next) => {
  // Keep legacy admin buttons on the same guarded workflow.
  if (req.user.role === 'admin' && ['checked_in','waiting'].includes(req.body.status)) return checkIn(req,res,next);
  if (req.user.role === 'admin' && req.body.status === 'now_serving') return startSession(req,res,next);
  if (req.user.role === 'admin' && req.body.status === 'completed') return completePhotography(req,res,next);
  try {
    const appt = await Appointment.findByPk(req.params.id);
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });

    let targetStatus = req.body.status;
    const updateData = {};

    if (req.user.role !== 'admin') {
      if (appt.client_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
      if (!canClientRequest(appt.status, targetStatus)) {
        return res.status(409).json({ error: `Cannot request ${String(targetStatus || '').replace(/_/g, ' ')} from ${appt.status.replace(/_/g, ' ')}` });
      }

      const settings = await StudioSettings.findByPk(1);
      const hoursRemaining = hoursUntilAppointment(appt.date, appt.time);
      const threshold = targetStatus === 'cancellation_requested'
        ? Number(settings?.cancellation_hours ?? 24)
        : Number(settings?.reschedule_hours ?? 48);
      // Cancellation requests remain possible; paid and proof-submitted bookings require Admin review.
      if (targetStatus === 'reschedule_requested') {
        const error = requestError(appt) || newScheduleError(appt,req.body.preferred_date,req.body.preferred_time);
        if (error) throw conflict(error);
        if (!cleanReason(req.body.reschedule_reason)) return res.status(400).json({error:'A reason is required.'});
      }

      const reason = targetStatus === 'cancellation_requested'
        ? req.body.cancellation_reason
        : req.body.reschedule_reason;
      if (!String(reason || '').trim()) return res.status(400).json({ error: 'A reason is required' });

      updateData.status = targetStatus;
      if (targetStatus === 'cancellation_requested') updateData.cancellation_reason = String(reason).trim().slice(0, 2000);
      if (targetStatus === 'reschedule_requested') updateData.reschedule_reason = requestRecord(req.body.preferred_date,req.body.preferred_time,reason,(scheduledTime(appt)-Date.now())/3600000<threshold);
    } else {
      // checked_in is retained in the database for compatibility, but the live workflow
      // goes directly to waiting so Scanner and Queue cannot drift apart.
      if (targetStatus === 'checked_in') targetStatus = 'waiting';
      if (targetStatus && !canAdminTransition(appt.status, targetStatus)) {
        return res.status(409).json({ error: `Invalid transition: ${appt.status.replace(/_/g, ' ')} → ${targetStatus.replace(/_/g, ' ')}` });
      }

      if (targetStatus) updateData.status = targetStatus;
      if (req.body.special_requests !== undefined) updateData.special_requests = String(req.body.special_requests || '').slice(0, 2000);

      if (targetStatus === 'rescheduled') {
        const newDate = req.body.date;
        const newTime = req.body.time;
        if (!['confirmed','rescheduled','reschedule_requested'].includes(appt.status)) throw conflict('Only confirmed bookings or pending reschedule requests can be rescheduled.');
        const error = newScheduleError(appt,newDate,newTime);
        if (error) throw conflict(error);
        if (!cleanReason(req.body.reschedule_reason)) return res.status(400).json({error:'An Admin reason is required.'});
        updateData.reschedule_reason = decisionRecord(appt,req.body.reschedule_reason,'approved',req.user.id,newDate,newTime);
        const availability = await getDateAvailability(newDate, { excludeAppointmentId: appt.id, packageId: appt.package_id });
        assertSlotAvailable(availability, newTime);
        updateData.date = newDate;
        updateData.time = newTime;
        updateData.queue_number = null;
        updateData.checked_in_at = null;
        updateData.queue_entry_at = null;
        updateData.service_start_at = null;
        updateData.service_end_at = null;
        updateData.checked_in_by = null;
      }

      if (appt.status === 'reschedule_requested' && targetStatus === 'confirmed') {
        if (!cleanReason(req.body.reschedule_reason)) return res.status(400).json({error:'A reason for denying the request is required.'});
        updateData.reschedule_reason = decisionRecord(appt,req.body.reschedule_reason,'denied',req.user.id);
      }
      if (targetStatus === 'completed') updateData.service_end_at = new Date();
      if (targetStatus === 'cancelled') updateData.queue_number = null;
    }

    if (!Object.keys(updateData).length) return res.status(400).json({ error: 'No valid appointment changes supplied' });
    const previousStatus = appt.status;
    if (targetStatus === 'rescheduled' && req.user.role === 'admin') {
      // A new schedule needs a fresh assignment; do not carry a potential conflict forward.
      await sequelize.transaction(async transaction => {
        await lockQueue(transaction);
        const current = await Appointment.findByPk(appt.id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!current || current.status !== previousStatus || current.date !== appt.date || current.time !== appt.time) throw conflict('Appointment changed. Refresh and retry.');
        const error = newScheduleError(current,updateData.date,updateData.time);
        if (error) throw conflict(error);
        const availability = await getDateAvailability(updateData.date, { excludeAppointmentId: appt.id, transaction, packageId: current.package_id });
        assertSlotAvailable(availability, updateData.time);
        await current.update(updateData, { transaction });
        if (updateData.date !== appt.date || updateData.time !== appt.time) {
          const workflow = await PhotoWorkflow.findByPk(appt.id, { transaction, lock: transaction.LOCK.UPDATE });
          if (workflow?.assigned_staff_id) {
            await Notification.create({ user_id: workflow.assigned_staff_id, title: 'Session Rescheduled', message: `${appt.tracking_number} was rescheduled and needs a new operator assignment.`, type: 'booking', related_id: appt.id, related_type: 'appointment' }, { transaction });
            await workflow.update({ assigned_staff_id: null, last_updated_by: req.user.id }, { transaction });
          }
        }
      });
      await appt.reload();
    } else {
      // All status requests use the same lock as check-in and booking allocation.
      await sequelize.transaction(async transaction => {
        await lockQueue(transaction);
        const current = await Appointment.findByPk(appt.id,{transaction,lock:transaction.LOCK.UPDATE});
        if (!current || current.status!==previousStatus || current.date!==appt.date || current.time!==appt.time) throw conflict('Appointment changed. Refresh and retry.');
        if(targetStatus==='no_show'&&req.user.role==='admin'){
          const settings=await StudioSettings.findByPk(1,{transaction});
          const error=noShowError(current,settings?.grace_period_minutes);
          if(error)throw conflict(error);
          if(pendingProof(current,await paymentRows(current.id,transaction)))throw conflict('Review the submitted payment proof before marking No Show.');
        }
        if(targetStatus==='cancellation_requested'&&req.user.role!=='admin'){
          if(current.client_id!==req.user.id||!canClientRequest(current.status,targetStatus))throw conflict('Booking changed. Refresh and retry.');
          const rows=await paymentRows(current.id,transaction);
          if(paymentProtection(current,rows)==='unpaid'){
            targetStatus='cancelled';updateData.status='cancelled';updateData.queue_number=null;
          }
        }
        if(req.user.role==='admin'&&['cancelled','rejected'].includes(targetStatus)&&current.status!==targetStatus){
          if(current.status==='now_serving')throw conflict('Complete the active photography session explicitly before resolving payment or cancellation.');
          const rows=await paymentRows(current.id,transaction);
          if(rows.some(p=>REVIEW.includes(p.status))||['payment_submitted','under_verification'].includes(current.payment_status))throw conflict('Review the submitted payment proof before closing this booking.');
          if(paymentProtection(current,rows)!=='unpaid'){
            const note=cleanReason(req.body.refund_decision);
            if(!note)throw conflict('Record the manual refund decision before closing this paid booking.');
            await ActivityLog.create({user_id:req.user.id,user_name:req.user.name||'Admin',action:'MANUAL_REFUND_DECISION',description:current.tracking_number+' | '+note,entity_type:'appointment',entity_id:current.id,ip_address:req.ip},{transaction});
          }
        }
        if (targetStatus==='reschedule_requested' && req.user.role!=='admin') {
          if (current.client_id!==req.user.id) throw conflict('Appointment ownership changed.');
          const error=requestError(current) || newScheduleError(current,req.body.preferred_date,req.body.preferred_time);
          if(error) throw conflict(error);
          const available=await getDateAvailability(req.body.preferred_date,{excludeAppointmentId:current.id,packageId:current.package_id,transaction});
          assertSlotAvailable(available,req.body.preferred_time);
          // Preferred slot is NOT reserved. Original date/time stays unchanged until approval.
        }
        await current.update(updateData,{transaction});
      });
      await appt.reload();
    }

    if (req.user.role !== 'admin' && targetStatus === 'cancelled') {
      await notify(appt.client_id,'Booking Cancelled','Your unpaid booking '+appt.tracking_number+' was cancelled and the slot released.','booking',appt.id,'appointment');
    } else if (req.user.role !== 'admin') {
      const isCancel = targetStatus === 'cancellation_requested';
      await notifyAdmins(
        isCancel ? 'Cancellation Request' : 'Reschedule Request',
        `${req.user.name || 'A client'} requested ${isCancel ? 'cancellation' : 'rescheduling'} for ${appt.tracking_number}.`,
        'booking', appt.id, 'appointment',
      );
    } else if (previousStatus === 'reschedule_requested' && targetStatus === 'confirmed') {
      await notify(appt.client_id,'Reschedule Request Denied','Your original appointment '+appt.tracking_number+' remains unchanged. Reason: '+cleanReason(req.body.reschedule_reason),'booking',appt.id,'appointment');
    } else if (targetStatus && (targetStatus !== previousStatus || targetStatus === 'rescheduled')) {
      const messages = {
        confirmed: ['Booking Confirmed', `Your appointment ${appt.tracking_number} has been confirmed.`],
        cancelled: ['Booking Cancelled', `Your appointment ${appt.tracking_number} has been cancelled.`],
        rejected: ['Booking Rejected', `Your booking ${appt.tracking_number} was not approved.`],
        rescheduled: ['Booking Rescheduled', `Your appointment ${appt.tracking_number} has been rescheduled to ${appt.date} at ${appt.time}.`],
        waiting: ['Checked In', `You are checked in for ${appt.tracking_number}. Queue #${appt.queue_number}.`],
        now_serving: ['Session Ongoing', `Your session ${appt.tracking_number} is now ongoing.`],
        completed: ['Session Completed', `Your session ${appt.tracking_number} has been completed. Thank you!`],
        no_show: ['Appointment Marked No Show', `Appointment ${appt.tracking_number} was marked as no-show.`],
      };
      if (messages[targetStatus]) {
        await notify(appt.client_id, ...messages[targetStatus], targetStatus === 'waiting' || targetStatus === 'now_serving' ? 'queue' : 'booking', appt.id, 'appointment');
      }
    }

    await logActivity(req, 'APPOINTMENT_UPDATE', 'Status: '+previousStatus+' → '+appt.status+(targetStatus==='rescheduled'?' | New schedule: '+appt.date+' '+appt.time+' | Reason: '+cleanReason(req.body.reschedule_reason):''), appt.id);
    const updated = await Appointment.findByPk(appt.id, { include: appointmentInclude });

    // Status updates are delivered through in-app notifications.
    res.json({ appointment: await appointmentPayload(updated, req.user.role) });
  } catch (err) { next(err); }
});

module.exports = router;

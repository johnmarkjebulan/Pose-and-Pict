const { Op } = require('sequelize');
const { Appointment, Notification, PhotoWorkflow, User } = require('../models');
const { dateKeyInTimeZone } = require('../utils/dateTime');
const { reminderStage, sessionWarningStage, noticeId } = require('../utils/timedNotices');
const {sweepUnpaidBookings}=require('./unpaidBookingLifecycle');
let running = false;
async function emitOnce(appointment, userId, event, scheduleKey, title, message, type) {
  const id = noticeId(appointment.id, userId, event, scheduleKey);
  await Notification.findOrCreate({ where: { id }, defaults: { user_id:userId,title,message,type,read:false,related_id:appointment.id,related_type:'appointment' } });
}
async function checkTimedNotifications() {
  if (running) return;
  running = true;
  try {
    const now = new Date();
    await sweepUnpaidBookings(now.getTime());
    const tomorrow = new Date(now.getTime()+86400000);
    const appointments = await Appointment.findAll({where:{[Op.or]:[
      {status:{[Op.in]:['confirmed','rescheduled']},date:{[Op.between]:[dateKeyInTimeZone(now),dateKeyInTimeZone(tomorrow)]}},
      {status:'now_serving'}
    ]},include:[{model:PhotoWorkflow,as:'photoWorkflow',attributes:['assigned_staff_id']}]});
    let admins;
    for (const a of appointments) {
      const reminder = reminderStage(a,now);
      if (reminder) await emitOnce(a,a.client_id,`reminder-${reminder}`,`${a.date} ${a.time}`,`Appointment Reminder (${reminder==='1h'?'1 hour':'24 hours'})`, `Your booking ${a.tracking_number} is scheduled for ${a.date} at ${a.time} PHT. Please arrive on time.`, 'booking');
      const assignedId=a.photoWorkflow?.assigned_staff_id;
      if(reminder&&assignedId){const operator=await User.findOne({where:{id:assignedId,role:{[Op.in]:['admin','staff']},is_active:true},attributes:['id']});if(operator)await emitOnce(a,operator.id,'assigned-reminder-'+reminder,a.date+' '+a.time,'Upcoming assigned session',a.tracking_number+' is scheduled for '+a.date+' '+a.time+' PHT.','booking');}
      const warning = sessionWarningStage(a,now);
      if (!warning) continue;
      admins ||= await User.findAll({where:{role:'admin',is_active:true},attributes:['id']});
      const assigned = a.photoWorkflow?.assigned_staff_id;
      const staff = assigned ? await User.findOne({where:{id:assigned,role:'staff',is_active:true},attributes:['id']}) : null;
      const recipients = new Set([...admins.map(u=>u.id), ...(staff?[staff.id]:[])]);
      const message = warning==='expired'?'Scheduled session time has ended. Complete the session manually when finished.':`${warning==='5m'?'Five minutes':'One minute'} or less remains in the scheduled session.`;
      for(const userId of recipients) await emitOnce(a,userId,`session-${warning}`,new Date(a.service_start_at || a.service_end_at).toISOString(),warning==='expired'?'Session Time Reached':'Session Countdown Warning',`${a.tracking_number}: ${message}`,'queue');
    }
    const processing=await PhotoWorkflow.findAll({where:{stage:'photo_processing',released_at:null},include:[{model:Appointment,as:'appointment',required:true,where:{status:'completed',service_end_at:{[Op.lte]:new Date(now.getTime()-15*60000)}},attributes:['id','tracking_number','service_end_at']}]});
    for(const job of processing){
      const owner=job.last_updated_by?await User.findOne({where:{id:job.last_updated_by,is_active:true,role:{[Op.in]:['admin','staff']}},attributes:['id']}):null;
      if(!owner)admins ||= await User.findAll({where:{role:'admin',is_active:true},attributes:['id']});
      for(const u of owner?[owner]:admins)await emitOnce(job.appointment,u.id,'photo-release-reminder',new Date(job.appointment.service_end_at).toISOString(),'Photos awaiting release',job.appointment.tracking_number+' still needs confirmed photo handover.','booking');
    }
  } finally { running = false; }
}
module.exports = {checkTimedNotifications};

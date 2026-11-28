const { Op } = require('sequelize');
const { Appointment, Notification, PhotoWorkflow, User } = require('../models');
const { dateKeyInTimeZone } = require('../utils/dateTime');
const { reminderStage, sessionWarningStage, noticeId } = require('../utils/timedNotices');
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
    const tomorrow = new Date(now.getTime()+86400000);
    const appointments = await Appointment.findAll({where:{[Op.or]:[
      {status:{[Op.in]:['confirmed','rescheduled']},date:{[Op.between]:[dateKeyInTimeZone(now),dateKeyInTimeZone(tomorrow)]}},
      {status:'now_serving'}
    ]},include:[{model:PhotoWorkflow,as:'photoWorkflow',attributes:['assigned_staff_id']}]});
    let admins;
    for (const a of appointments) {
      const reminder = reminderStage(a,now);
      if (reminder) await emitOnce(a,a.client_id,`reminder-${reminder}`,`${a.date} ${a.time}`,`Appointment Reminder (${reminder==='1h'?'1 hour':'24 hours'})`, `Your booking ${a.tracking_number} is scheduled for ${a.date} at ${a.time} PHT. Please arrive on time.`, 'booking');
      const warning = sessionWarningStage(a,now);
      if (!warning) continue;
      admins ||= await User.findAll({where:{role:'admin',is_active:true},attributes:['id']});
      const assigned = a.photoWorkflow?.assigned_staff_id;
      const staff = assigned ? await User.findOne({where:{id:assigned,role:'staff',is_active:true},attributes:['id']}) : null;
      const recipients = new Set([...admins.map(u=>u.id), ...(staff?[staff.id]:[])]);
      const message = warning==='expired'?'Scheduled session time has ended. Complete the session manually when finished.':`${warning==='5m'?'Five minutes':'One minute'} or less remains in the scheduled session.`;
      for(const userId of recipients) await emitOnce(a,userId,`session-${warning}`,new Date(a.service_start_at || a.service_end_at).toISOString(),warning==='expired'?'Session Time Reached':'Session Countdown Warning',`${a.tracking_number}: ${message}`,'queue');
    }
  } finally { running = false; }
}
module.exports = {checkTimedNotifications};

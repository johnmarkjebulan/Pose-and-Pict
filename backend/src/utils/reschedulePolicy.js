const {isValidDateKey,isValidTime}=require('./dateTime');
const {scheduledTime}=require('./sessionSecurity');
const eligible=new Set(['confirmed','rescheduled']);
function requestError(appt,now=Date.now()) {
  if (!eligible.has(appt.status)) return 'Only confirmed or rescheduled appointments can request a new schedule.';
  if (!Number.isFinite(scheduledTime(appt)) || scheduledTime(appt)<=now) return 'The scheduled start has passed. Contact the studio for assistance.';
  return null;
}
function newScheduleError(appt,date,time,now=Date.now()) {
  if (typeof date!=='string' || typeof time!=='string' || !isValidDateKey(date) || !isValidTime(time)) return 'Select a valid new date and time.';
  if (scheduledTime({date,time})<=now) return 'Choose a future schedule.';
  if (date===appt.date && time===String(appt.time).slice(0,5)) return 'Choose a different schedule from the original booking.';
  return null;
}
function cleanReason(value) { return typeof value==='string' ? value.trim().slice(0,700) : ''; }
function parseReason(value) {
  try { const p=JSON.parse(value); if(p && p.version==='pose-reschedule-v1' && typeof p.reason==='string') return p; } catch {}
  return {version:'pose-reschedule-v1',reason:typeof value==='string'?value:''};
}
function requestRecord(date,time,reason,late) {
  return JSON.stringify({version:'pose-reschedule-v1',preferred_date:date,preferred_time:time,reason:cleanReason(reason),late:late===true});
}
function decisionRecord(appt,reason,decision,actor,date,time) {
  const prior=appt.status==='reschedule_requested'?parseReason(appt.reschedule_reason):{version:'pose-reschedule-v1',reason:''};
  return JSON.stringify({...prior,decision,admin_reason:cleanReason(reason),decided_by:actor,original_date:appt.date,original_time:appt.time,...(decision==='approved'?{approved_date:date,approved_time:time}:{})});
}
module.exports={requestError,newScheduleError,cleanReason,parseReason,requestRecord,decisionRecord};

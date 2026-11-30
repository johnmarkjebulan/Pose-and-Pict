const { scheduledTime }=require('./sessionSecurity');
const { validDuration }=require('./schedulingPolicy');
const { normalizeSettings }=require('./availabilityCore');
const LIVE_STATUSES=['pending','confirmed','cancellation_requested','reschedule_requested','rescheduled','checked_in','waiting','now_serving'];
function problem(message,status=409){return Object.assign(new Error(message),{status});}
async function lockStudio(StudioSettings,transaction){
  const settings=await StudioSettings.findByPk(1,{transaction,lock:transaction.LOCK.UPDATE});
  if(!settings)throw problem('Initialize studio settings first.',503);
  return settings;
}
// All money arithmetic is in integer centavos.
function paymentTotals(total,verified,pending){
  const price=Math.round(Number(total)*100), paid=Math.round(Number(verified)*100);
  if(!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(paid)||paid<0)throw problem('Payment totals require review.');
  const remaining=Math.max(0,price-paid);
  return {amount_paid:paid/100,remaining_balance:remaining/100,payment_status:remaining===0?'fully_paid':paid>0?'partially_paid':pending>0?'payment_submitted':'payment_required'};
}
function blockConflict(date,time,settingsInput,rows,now=Date.now()){
  const settings=normalizeSettings(settingsInput),start=scheduledTime({date,time}),end=start+settings.slot_interval_minutes*60000;
  for(const row of rows){
    if(!LIVE_STATUSES.includes(row.status))continue;
    const booked=scheduledTime(row),duration=Number(row.package?.duration);
    if(!Number.isFinite(booked)||!validDuration(duration))return 'Existing reservation needs review before blocking time.';
    let from=booked,to=booked+duration*60000;
    if(row.status==='now_serving'){
      const actual=Date.parse(row.service_start_at||'');
      if(Number.isFinite(actual))from=Math.min(from,actual);
      to=Math.max(to,Number.isFinite(actual)?actual+duration*60000:to,Date.parse(row.service_end_at||'')||0,now);
      // An unfinished session has no reliable end; do not change today's blocks underneath it.
      return 'Complete the active photography session before blocking this date.';
    }
    if(start<to+settings.preparation_buffer_minutes*60000&&from<end)return 'Blocked period would overlap an existing reservation or its preparation buffer.';
  }
  return null;
}
function resetConflict(date,time,settings,rows){
  // Even a default start may need a special opening to fit the booked duration.
  return rows.some(r=>LIVE_STATUSES.includes(r.status)&&r.time===time)?'This special opening has an existing reservation. Keep it until the booking is resolved.':null;
}
function noShowError(row,grace,now=Date.now()){
  if(row.status==='no_show')return null;
  if(!['confirmed','rescheduled'].includes(row.status)||row.checked_in_at)return 'Only a customer who has not checked in can be marked No Show.';
  const time=scheduledTime(row),minutes=Number(grace??15);
  if(!Number.isFinite(time)||!Number.isFinite(minutes)||minutes<0)return 'Review the appointment schedule and grace period first.';
  return now<time+minutes*60000?'The check-in grace period has not ended.':null;
}
module.exports={LIVE_STATUSES,problem,lockStudio,paymentTotals,blockConflict,resetConflict,noShowError};

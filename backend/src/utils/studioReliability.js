const {scheduledTime}=require('./sessionSecurity');
const {dateKeyInTimeZone,weekdayKey,isValidTime,minutesFromTime}=require('./dateTime');
const {validDuration,durationSlotError}=require('./schedulingPolicy');
const {normalizeSettings,generateDefaultSlots,OCCUPYING_STATUSES,WHOLE_DAY,REMOVED_PREFIX}=require('./availabilityCore');
const {LIVE_STATUSES}=require('./studioIntegrity');
const {REVIEW}=require('./finalBookingPolicy');
const MIN=60000;
const TERMINAL=['cancelled','rejected','no_show','completed','now_serving','waiting','checked_in'];
function terminalPaymentError(appointment,status){return status!=='rejected'&&TERMINAL.includes(appointment.status)?'This booking is closed or already in service. Reconcile the payment with the studio; ordinary verification cannot change it.':null;}
function pendingProof(a,rows){return REVIEW.includes(a.payment_status)||rows.some(p=>REVIEW.includes(p.status));}
function lateSessionError({appointment,now,duration,settings,reservations,overrides}){
 const scheduled=scheduledTime(appointment);
 if(!Number.isFinite(scheduled)||!validDuration(duration))return 'Review the booked session time and duration.';
 if(now<scheduled)return null;
 const buffer=settings.preparation_buffer_minutes*MIN, end=now+Number(duration)*MIN,ready=end+buffer;
 const midnight=scheduledTime({date:appointment.date,time:'00:00'});
 if(ready>midnight+1440*MIN)return 'Session and preparation would cross midnight. Reschedule with Admin.';
 const hours=settings.business_hours[weekdayKey(appointment.date)];
 const special=overrides.some(r=>r.time===appointment.time&&!r.blocked);
 if(!special&&(!hours||hours.closed||!isValidTime(hours.close)||end>scheduledTime({date:appointment.date,time:hours.close})))return 'Session would exceed current studio hours. Ask Admin to arrange a special schedule.';
 for(const row of overrides){
  if(row.blocked&&row.time===WHOLE_DAY)return 'Studio is blocked for this date.';
  if(row.blocked&&isValidTime(row.time)){const start=scheduledTime({date:appointment.date,time:row.time});if(now<start+settings.slot_interval_minutes*MIN&&start<ready)return 'Session conflicts with a blocked period.';}
 }
 for(const row of reservations){
  if(row.id===appointment.id||row.date!==appointment.date||!LIVE_STATUSES.includes(row.status))continue;
  const start=scheduledTime(row);if(!Number.isFinite(start))return 'An existing reservation needs review.';
  if(start>=scheduled&&start<ready)return 'Session and preparation would overlap another reservation. Ask Admin to resolve the affected booking first.';
  // A prior reservation that has not been resolved also protects its scheduled interval.
  if(start<scheduled){if(!validDuration(row.package?.duration))return 'An earlier reservation needs review.';if(start+Number(row.package.duration)*MIN+buffer>now)return 'An earlier reservation overlaps this session. Ask Admin to resolve it first.';}
 }
 return null;
}
function dayRuleKey(settings,date){const h=settings.business_hours[weekdayKey(date)]||{};return JSON.stringify([h.open,h.close,Boolean(h.closed),settings.slot_interval_minutes,settings.preparation_buffer_minutes]);}
function schedulingRulesChanged(before,after){const a=normalizeSettings(before),b=normalizeSettings(after);return a.daily_capacity!==b.daily_capacity||a.daily_limit_enabled!==b.daily_limit_enabled||a.slot_interval_minutes!==b.slot_interval_minutes||a.preparation_buffer_minutes!==b.preparation_buffer_minutes||Object.keys(a.business_hours).filter(k=>!k.startsWith('_')).some(k=>JSON.stringify(a.business_hours[k])!==JSON.stringify(b.business_hours[k]));}
function settingsConflict(before,after,rows,overrides,now=Date.now()){
 const old=normalizeSettings(before),next=normalizeSettings(after),today=dateKeyInTimeZone(new Date(now));
 if(!schedulingRulesChanged(old,next))return null;
 const grouped=new Map(),scheduleMap=new Map();
 for(const a of rows){if(a.date>=today&&OCCUPYING_STATUSES.includes(a.status)){if(!grouped.has(a.date))grouped.set(a.date,[]);grouped.get(a.date).push(a);}}
 for(const row of overrides){if(!scheduleMap.has(row.date))scheduleMap.set(row.date,[]);scheduleMap.get(row.date).push(row);}
 for(const [date,appointments] of grouped){
  const live=appointments.filter(a=>LIVE_STATUSES.includes(a.status));if(!live.length)continue;
  const dayChanged=dayRuleKey(old,date)!==dayRuleKey(next,date),rules=scheduleMap.get(date)||[];
  const tighter=next.daily_limit_enabled&&(!old.daily_limit_enabled||next.daily_capacity<old.daily_capacity);
  if(tighter&&appointments.length>next.daily_capacity)return 'New daily limit is below existing bookings on '+date+'. Resolve them first.';
  if(!dayChanged)continue;
  if(live.some(a=>['now_serving','checked_in','waiting'].includes(a.status)))return 'Finish or resolve active/checked-in bookings on '+date+' before changing their operating rules.';
  for(const a of live){
   const stamp=scheduledTime(a);if(!Number.isFinite(stamp))return 'Existing booking needs schedule review: '+a.tracking_number;
   if(stamp<=now)continue;
   const special=rules.some(r=>r.time===a.time&&!r.blocked),removed=rules.some(r=>r.time===REMOVED_PREFIX+a.time);
   const oldStart=!removed&&(special||generateDefaultSlots(date,old).includes(a.time));
   const newStart=!removed&&(special||generateDefaultSlots(date,next).includes(a.time));
   if(oldStart&&!newStart)return 'New rules remove reserved start '+date+' '+a.time+'. Keep the slot or reschedule explicitly.';
   const other=appointments.filter(r=>r.id!==a.id);
   const beforeError=durationSlotError(date,a.time,a.package?.duration,old,other,rules,now);
   const afterError=durationSlotError(date,a.time,a.package?.duration,next,other,rules,now);
   if(afterError&&afterError!==beforeError)return 'New rules conflict with '+a.tracking_number+' on '+date+' '+a.time+': '+afterError+'.';
  }
 }
 return null;
}
module.exports={terminalPaymentError,pendingProof,lateSessionError,schedulingRulesChanged,settingsConflict};

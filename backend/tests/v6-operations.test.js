const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {reminderStage,sessionWarningStage,noticeId}=require('../src/utils/timedNotices');
const {computeDateAvailability,WHOLE_DAY}=require('../src/utils/availabilityCore');
const {autoCompleteDueSessions}=require('../src/services/appointmentLifecycle');
const appointment={date:'2031-01-06',time:'10:00',status:'confirmed',payment_status:'verified',total_price:500,amount_paid:500};
const start=Date.parse('2031-01-06T10:00:00+08:00');
test('appointment reminders respect Philippine time, verified payment, confirmation and expiry',()=>{
 assert.equal(reminderStage(appointment,start-86400001),null);
 assert.equal(reminderStage(appointment,start-86400000),'24h');
 assert.equal(reminderStage(appointment,start-3600000),'1h');
 assert.equal(reminderStage(appointment,start),null);
 assert.equal(reminderStage({...appointment,status:'cancelled'},start-10000),null);
 assert.equal(reminderStage({...appointment,amount_paid:200},start-10000),null);
});
test('session warnings are bounded to active sessions and never auto-complete',async()=>{
 const active={status:'now_serving',service_end_at:new Date(start)};
 assert.equal(sessionWarningStage(active,start-300001),null);
 assert.equal(sessionWarningStage(active,start-300000),'5m');
 assert.equal(sessionWarningStage(active,start-60000),'1m');
 assert.equal(sessionWarningStage(active,start),'expired');
 assert.equal(sessionWarningStage({...active,status:'completed'},start),null);
 assert.equal(await autoCompleteDueSessions(),0);
});
test('notice IDs persist across restarts and differ by recipient, interval and schedule',()=>{
 const a=noticeId('a','client','24h','date1');
 assert.match(a,/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(a,noticeId('a','client','24h','date1'));
 for(const args of [['a','staff','24h','date1'],['a','client','1h','date1'],['a','client','24h','date2']])assert.notEqual(a,noticeId(...args));
});
test('whole-day override closes every default and special slot, and removal preserves overrides',()=>{
 const date='2031-01-06', special={time:'08:00',blocked:false,max_capacity:2}, normalBlock={time:'10:00',blocked:true,max_capacity:2};
 const closed=computeDateAvailability(date,{},[],[special,normalBlock,{time:WHOLE_DAY,blocked:true,max_capacity:1}]);
 assert.equal(closed.closed,true);assert.equal(closed.whole_day_blocked,true);assert.equal(closed.daily_remaining,0);assert.ok(closed.slots.length);assert.ok(closed.slots.every(s=>!s.available&&s.blocked));
 const reopened=computeDateAvailability(date,{},[],[special,normalBlock]);
 assert.equal(reopened.closed,false);assert.equal(reopened.slots.find(s=>s.time==='08:00').available,true);assert.equal(reopened.slots.find(s=>s.time==='10:00').blocked,true);
});
test('whole-day route and assignment availability remain administrator-only and guarded',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../src/routes/bookings/schedules.js'),'utf8');
 assert.match(source,/router\.put\('\/whole-day', authenticate, requireAdmin/);assert.match(source,/status:\{\[Op\.in\]:OCCUPYING_STATUSES\}/);assert.match(source,/lock:transaction\.LOCK\.UPDATE/);
 const booking=fs.readFileSync(path.join(__dirname,'../src/routes/bookings/appointments.js'),'utf8');
 assert.match(booking,/router\.get\('\/:id\/staff-availability', authenticate, requireAdmin/);assert.match(booking,/async \(transaction\) => \{\s*await lockQueue\(transaction\);\s*const pkg/);assert.match(booking,/req\.user\.role !== 'client'/);
});

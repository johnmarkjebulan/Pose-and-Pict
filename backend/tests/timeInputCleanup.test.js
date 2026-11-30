const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'../../frontend/src',p),'utf8');
test('admin manual time remains editable without the duplicate time picker',()=>{
 const source=read('components/common/EditableTime.jsx');
 assert.doesNotMatch(source,/Choose time instead/);
 assert.match(source,/value=\{draft\} disabled=\{disabled\} onChange=\{e=>change\(e.target.value\)\}/);
 assert.match(source,/parseTypedTime\(draft\)/);
 assert.match(read('pages/admin/Settings.jsx'),/<EditableTime/);
 assert.match(read('pages/admin/Schedules.jsx'),/<EditableTime/);
});
test('client booking uses server-listed slots without duplicate manual time search',()=>{
 const source=read('pages/client/Book.jsx');
 assert.doesNotMatch(source,/SlotTimeEntry/);
 assert.match(source,/selectedAvailability\.slots\.map/);
 assert.match(source,/disabled=\{!slot\.available\}/);
 assert.match(source,/onSelectTime\(slot\.time\)/);
});
test('client reschedule keeps available-time dropdown and admin retains manual slot entry',()=>{
 const source=read('pages/client/Appointments.jsx');
 assert.doesNotMatch(source,/SlotTimeEntry/);
 assert.match(source,/preferredSlots\.map/);
 assert.match(source,/onChange=\{e=>setPreferredTime\(e.target.value\)\}/);
 assert.match(read('pages/admin/Appointments.jsx'),/<SlotTimeEntry/);
});

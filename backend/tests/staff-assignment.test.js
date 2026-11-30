const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { canAssignStaff, overlappingAssignment } = require('../src/utils/staffAssignment');
const booking = (id, time, extra = {}) => ({ id, date: '2026-12-01', time, status: 'confirmed', package: { duration: 60 }, ...extra });

test('staff assignments are editable before session starts, not in completed history', () => {
  for (const status of ['confirmed','rescheduled','checked_in','waiting']) assert.equal(canAssignStaff(status), true);
  for (const status of ['pending','now_serving','completed','cancelled','rejected','no_show']) assert.equal(canAssignStaff(status), false);
});
test('staff overlap detection allows adjacent sessions, other dates, and completed records', () => {
  const target = booking('a','10:00');
  const clash = booking('b','10:30');
  assert.equal(overlappingAssignment(target,[clash]),clash);
  assert.equal(overlappingAssignment(target,[booking('b','09:00'),booking('c','11:00'),booking('d','10:00',{date:'2026-12-02'}),booking('e','10:00',{status:'completed'}),target]),undefined);
  assert.ok(overlappingAssignment(target,[booking('f','09:30',{status:'reschedule_requested'})]));
});
test('actual ongoing window prevents a conflicting assignment when a session runs late', () => {
  const active = booking('b','09:00',{status:'now_serving',service_start_at:'2026-12-01T10:15:00+08:00',service_end_at:'2026-12-01T11:15:00+08:00'});
  assert.equal(overlappingAssignment(booking('a','10:00'),[active]),active);
});
test('assignment route has Admin authorization, active staff validation, transactional lock and notifications', () => {
  const source = fs.readFileSync(path.join(__dirname,'../src/routes/bookings/appointments.js'),'utf8');
  const route = source.slice(source.indexOf("router.patch('/:id/assigned-staff'"),source.indexOf('// POST /api/appointments/:id/session/start'));
  assert.match(route,/authenticate, requireAdmin/);
  assert.match(route,/await lockQueue\(transaction\)/);
  assert.match(route,/role: \{ \[Op\.in\]: \['admin', 'staff'\] \}, is_active: true/);
  assert.match(route,/checked_in_by: staffId/);
  assert.match(route,/overlappingAssignment/);
  assert.match(route,/New Session Assignment/);
  assert.match(route,/Session Assignment Removed/);
  assert.doesNotMatch(route,/gallery_url|ready_at|released_at/);
});

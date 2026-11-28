const test = require('node:test');
const assert = require('node:assert/strict');
const {parseRange, summarize} = require('../src/utils/analyticsRange');
test('date filter includes Philippine midnight and excludes next day', () => {
  const r = parseRange('2026-11-01','2026-11-01');
  assert.equal(r.start.toISOString(),'2026-10-31T16:00:00.000Z');
  assert.equal(r.end.toISOString(),'2026-11-01T16:00:00.000Z');
  const data = summarize(r, [{date:'2026-11-01', status:'completed',package_id:'p',package:{name:'Candid'}},{date:'2026-11-02',status:'completed',package_id:'p'}], [{status:'verified',amount:299,verified_at:'2026-10-31T16:00:00Z'},{status:'verified',amount:999,verified_at:'2026-11-01T16:00:00Z'},{status:'rejected',amount:100,verified_at:'2026-11-01T00:00:00Z'}]);
  assert.equal(data.totalAppts,1); assert.equal(data.completedAppts,1); assert.equal(data.totalRevenue,299); assert.equal(data.packageData[0].bookings,1);
});
test('invalid or reversed dates fail',()=>{assert.throws(()=>parseRange('2026-02-30','2026-03-01'));assert.throws(()=>parseRange('2026-11-02','2026-11-01'));});

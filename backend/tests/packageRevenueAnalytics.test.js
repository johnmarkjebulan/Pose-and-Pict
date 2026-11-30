const test=require('node:test');
const assert=require('node:assert/strict');
const {parseRange,summarize}=require('../src/utils/analyticsRange');
const range=parseRange('2026-12-01','2026-12-01');
const p=(id,packageId,amount,overrides={})=>({appointment_id:id,appointment:{id,package_id:packageId,package:{name:packageId==='a'?'Candid':'Portrait'}},amount,status:'verified',verified_at:'2026-12-01T01:00:00Z',...overrides});
test('verified payments for the same package aggregate into one revenue bar',()=>{
 const r=summarize(range,[],[p('one','a',299),p('two','a',299),p('three','b',399)]);
 assert.equal(r.packageRevenue.length,2);assert.equal(r.packageRevenue[0].id,'a');assert.equal(r.packageRevenue[0].revenue,598);assert.equal(r.packageRevenue[0].paidBookings,2);assert.equal(r.totalRevenue,997);
});
test('payment date range is independent of appointment date and excludes unverified payments',()=>{
 const r=summarize(range,[],[p('future','a',349),p('rejected','a',299,{status:'rejected'}),p('outside','b',399,{verified_at:'2026-12-01T16:00:00Z'})]);
 assert.equal(r.totalAppts,0);assert.equal(r.packageRevenue[0].revenue,349);assert.equal(r.totalRevenue,349);
});
test('actual paid amounts including add-ons and cents are used, distinct bookings are not double counted',()=>{
 const r=summarize(range,[],[p('one','a','299.25'),p('one','a','50.75'),p('two','a','299.00')]);
 assert.equal(r.totalRevenue,649);assert.equal(r.packageRevenue[0].revenue,649);assert.equal(r.packageRevenue[0].paidBookings,2);assert.equal(r.packageRevenue[0].paymentCount,3);
});
test('unlinked legacy payments stay visible and package revenue reconciles with total',()=>{
 const r=summarize(range,[],[p('one','a',299),p('legacy','b',50,{appointment:null}),p('two','b',399)]);
 assert.equal(r.packageRevenue.find(x=>x.id===null).revenue,50);assert.equal(r.packageRevenue.reduce((s,x)=>s+Math.round(x.revenue*100),0),Math.round(r.totalRevenue*100));
});
test('distinct package IDs stay separate even when their displayed names are identical',()=>{
 const r=summarize(range,[],[p('one','a',299),p('two','b',299,{appointment:{id:'two',package_id:'b',package:{name:'Candid'}}})]);
 assert.equal(r.packageRevenue.length,2);assert.equal(r.packageRevenue[0].name,r.packageRevenue[1].name);assert.equal(r.totalRevenue,598);
});
test('empty date range shows no fabricated revenue bars',()=>{const r=summarize(range,[],[]);assert.deepEqual(r.packageRevenue,[]);assert.equal(r.totalRevenue,0);});

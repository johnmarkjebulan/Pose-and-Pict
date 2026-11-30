const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {sessionBinding,validSessionBinding}=require('../src/utils/sessionBinding');
const secret='test-secret-only';
test('password-bound sessions reject old passwords and unsigned legacy tokens',()=>{
 const token=sessionBinding('old-hash',secret);assert.ok(validSessionBinding(token,'old-hash',secret));
 assert.equal(validSessionBinding(token,'new-hash',secret),false);assert.equal(validSessionBinding(undefined,'old-hash',secret),false);assert.equal(validSessionBinding('bad','old-hash',secret),false);
 assert.equal(validSessionBinding(token,'old-hash','different'),false);
});
// Execute the real payment route handler with in-memory model and transaction doubles.
const source=fs.readFileSync(path.join(__dirname,'../src/routes/billing/payments.js'),'utf8');
function harness(initial='payment_submitted',readFails=false,duplicate=false,reference='TEST-REF-001'){
 const calls={updates:0,recalc:0,notify:0,log:0,reads:0,commit:0,rollback:0};
 const appt={id:'a',total_price:299,status:'confirmed',tracking_number:'SP-2026-0001'};
 const payment={id:'p',appointment_id:'a',client_id:'c',status:initial,amount:299,reference_number:reference,async update(data){calls.updates++;Object.assign(this,data);}};
 const tx={LOCK:{UPDATE:'UPDATE'}};let handler;
 const sequelize={async transaction(fn){const before=payment.status;try{const result=await fn(tx);calls.commit++;return result;}catch(e){payment.status=before;calls.rollback++;throw e;}}};
 const Payment={async findByPk(id,opts){if(opts.include){calls.reads++;assert.equal(opts.transaction,tx);if(readFails)throw Error('read failed');return {...payment};}return payment;},async findOne(opts){assert.equal(opts.transaction,tx);assert.equal(opts.where.status,'verified');return duplicate?{id:'other-payment'}:null;},async sum(){return 0;}};
 const deps={router:{patch(_path,_auth,_admin,fn){handler=fn;}},authenticate:()=>{},requireAdmin:()=>{},sequelize,lockStudio:async()=>{},StudioSettings:{},Payment,Appointment:{findByPk:async()=>appt},terminalPaymentError:()=>null,problem:(message,status=409)=>Object.assign(Error(message),{status}),Op:{ne:Symbol(),and:Symbol()},where:(a,b)=>({a,b}),fn:(...args)=>args,col:name=>name,FINAL_STATUSES:['verified','rejected'],recalculateAppointmentPayment:async()=>{calls.recalc++;},notifyClient:async()=>{calls.notify++;},logActivity:async()=>{calls.log++;},include:[],module:{exports:{}}};
 const route=source.slice(source.indexOf("router.patch('/:id', authenticate, requireAdmin"));
 new Function(...Object.keys(deps),route)(...Object.values(deps));
 async function run(status,notes){let body,error;await handler({params:{id:'p'},body:{status,notes},user:{id:'admin'}},{json(v){body=v;}},e=>{error=e;});return {body,error};}
 return {run,calls,payment};
}
test('approval returns verified response, notification and audit after commit',async()=>{const h=harness();const r=await h.run('verified');assert.equal(r.error,undefined);assert.equal(r.body.payment.status,'verified');assert.equal(h.calls.updates,1);assert.equal(h.calls.recalc,1);assert.equal(h.calls.notify,1);assert.equal(h.calls.log,1);assert.equal(h.calls.commit,1);});
test('identical approval retry does not change money or duplicate notices',async()=>{const h=harness('verified');const r=await h.run('verified');assert.equal(r.body.payment.status,'verified');assert.equal(h.calls.updates,0);assert.equal(h.calls.recalc,0);assert.equal(h.calls.notify,0);assert.equal(h.calls.log,0);});
test('a failed response read rolls back before notifications',async()=>{const h=harness('payment_submitted',true);const r=await h.run('verified');assert.match(r.error.message,/read failed/);assert.equal(h.payment.status,'payment_submitted');assert.equal(h.calls.rollback,1);assert.equal(h.calls.notify,0);});
test('reject retains reason and retry cannot reverse a verified payment',async()=>{const h=harness();const r=await h.run('rejected','Invalid receipt');assert.equal(r.body.payment.notes,'Invalid receipt');const paid=harness('verified');const x=await paid.run('rejected');assert.equal(x.error.status,409);assert.equal(paid.calls.updates,0);});


test('duplicate verified reference blocks approval without financial changes',async()=>{
 const h=harness('payment_submitted',false,true);
 const r=await h.run('verified');
 assert.equal(r.error.status,409);
 assert.match(r.error.message,/another verified payment/);
 assert.equal(h.payment.status,'payment_submitted');
 assert.equal(h.calls.updates,0);
 assert.equal(h.calls.recalc,0);
 assert.equal(h.calls.notify,0);
 assert.equal(h.calls.rollback,1);
});

test('missing payment reference blocks new verification',async()=>{
 const h=harness('payment_submitted',false,false,'   ');
 const r=await h.run('verified');
 assert.equal(r.error.status,409);
 assert.equal(h.calls.updates,0);
 assert.equal(h.calls.recalc,0);
 assert.equal(h.calls.rollback,1);
});
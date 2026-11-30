const {Op}=require('sequelize');
const {sequelize,StudioSettings,Appointment,Payment,Notification,ActivityLog}=require('../models');
const {lockStudio}=require('../utils/studioIntegrity');
const {noticeId}=require('../utils/timedNotices');
const {ELIGIBLE,holdDeadline,expired}=require('../utils/finalBookingPolicy');
let rolloutPromise;
async function getRollout(){
  if(!rolloutPromise)rolloutPromise=sequelize.transaction(async transaction=>{
    const settings=await StudioSettings.findByPk(1,{transaction,lock:transaction.LOCK.UPDATE});
    if(!settings)return null;
    const raw=settings.business_hours||{},hours=typeof raw==='string'?JSON.parse(raw):{...raw};
    const existing=hours._unpaid_expiry_started_at;
    if(typeof existing==='string'&&Number.isFinite(Date.parse(existing)))return existing;
    if(existing!=null)throw Error('Invalid unpaid booking policy activation timestamp.');
    const started=new Date().toISOString();
    await settings.update({business_hours:{...hours,_unpaid_expiry_started_at:started}},{transaction});
    return started;
  });
  try{const value=await rolloutPromise;if(!value)rolloutPromise=null;return value;}catch(e){rolloutPromise=null;throw e;}
}
const candidateWhere=(now,rollout)=>({status:{[Op.in]:ELIGIBLE},payment_status:{[Op.in]:['payment_required','rejected']},amount_paid:0,createdAt:{[Op.gte]:new Date(rollout),[Op.lte]:new Date(now-20*60000)}});
async function paymentRows(id,transaction){return Payment.findAll({where:{appointment_id:id},attributes:['status','verified_at'],transaction});}
async function sweepUnpaidBookings(now=Date.now()){
  // Fast preflight; all decisions are re-read after acquiring the same lock as payment and booking writes.
  const rollout=await getRollout();
  if(!rollout||!await Appointment.count({where:candidateWhere(now,rollout)}))return 0;
  return sequelize.transaction(async transaction=>{
    await lockStudio(StudioSettings,transaction);
    const rows=await Appointment.findAll({where:candidateWhere(now,rollout),transaction,lock:transaction.LOCK.UPDATE});
    let count=0;
    for(const a of rows){
      const payments=await paymentRows(a.id,transaction),deadline=holdDeadline(a,payments,rollout);
      if(deadline===null)continue;
      if(expired(a,payments,now,rollout)){
        await a.update({status:'cancelled',queue_number:null,cancellation_reason:'Automatically cancelled: 30-minute payment proof deadline expired.'},{transaction});
        await ActivityLog.create({user_name:'System',action:'UNPAID_BOOKING_EXPIRED',description:a.tracking_number+' — no submitted or verified payment proof at deadline.',entity_type:'appointment',entity_id:a.id},{transaction});
        await Notification.findOrCreate({where:{id:noticeId(a.id,a.client_id,'hold-expired',deadline)},defaults:{user_id:a.client_id,title:'Booking expired',message:'Your unpaid booking '+a.tracking_number+' expired. Please select an available schedule to book again. If you already sent money, contact the studio.',type:'booking',read:false,related_id:a.id,related_type:'appointment'},transaction});
        count++;
      }else if(deadline-now<=10*60000){
        await Notification.findOrCreate({where:{id:noticeId(a.id,a.client_id,'hold-reminder',deadline)},defaults:{user_id:a.client_id,title:'Payment proof deadline approaching',message:'Submit payment proof for '+a.tracking_number+' before '+new Date(deadline).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' PHT. Your slot will be released if no valid submission is recorded.',type:'payment',read:false,related_id:a.id,related_type:'appointment'},transaction});
      }
    }
    return count;
  });
}
// Batch-read proof history only for eligible client rows; expose deadline, not private proof metadata.
async function clientDeadlineMap(rows){
 const eligible=rows.filter(a=>ELIGIBLE.includes(a.status)&&!a.checked_in_at&&Number(a.amount_paid)===0&&['payment_required','rejected'].includes(a.payment_status));
 const result=new Map();if(!eligible.length)return result;
 const rollout=await getRollout();if(!rollout)return result;
 const proofs=await Payment.findAll({where:{appointment_id:{[Op.in]:eligible.map(a=>a.id)}},attributes:['appointment_id','status','verified_at']});
 const byId=new Map();for(const p of proofs){if(!byId.has(p.appointment_id))byId.set(p.appointment_id,[]);byId.get(p.appointment_id).push(p);}
 for(const a of eligible){const deadline=holdDeadline(a,byId.get(a.id)||[],rollout);if(deadline!==null)result.set(a.id,new Date(deadline).toISOString());}
 return result;
}
module.exports={sweepUnpaidBookings,paymentRows,getRollout,clientDeadlineMap};

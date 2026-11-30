const HOLD_MS=30*60000;
const ROLLOUT_AT=null; // supplied from persisted studio settings, never from the client clock
const ELIGIBLE=['pending','confirmed','rescheduled','reschedule_requested'];
const REVIEW=['payment_submitted','under_verification'];
const stamp=v=>v==null?NaN:new Date(v).getTime();
function paymentProtection(a,rows){
  if(!Number.isFinite(Number(a.amount_paid))||a.amount_paid==null||Number(a.amount_paid)!==0)return 'paid_or_review';
  if(!['payment_required','rejected'].includes(a.payment_status))return 'paid_or_review';
  if(rows.some(p=>p.status!=='rejected'))return 'paid_or_review';
  return 'unpaid';
}
function holdDeadline(a,rows,rollout=ROLLOUT_AT){
  if(!ELIGIBLE.includes(a.status)||a.checked_in_at||paymentProtection(a,rows)!=='unpaid')return null;
  let t=stamp(a.createdAt??a.created_at),cutoff=stamp(rollout);
  if(!Number.isFinite(t)||!Number.isFinite(cutoff)||t<cutoff)return null;
  for(const p of rows){const reviewed=stamp(p.verified_at);if(!Number.isFinite(reviewed))return null;t=Math.max(t,reviewed);}
  return t+HOLD_MS;
}
function expired(a,rows,now=Date.now(),rollout=ROLLOUT_AT){const deadline=holdDeadline(a,rows,rollout);return deadline!==null&&now>=deadline;}
module.exports={HOLD_MS,ROLLOUT_AT,ELIGIBLE,REVIEW,paymentProtection,holdDeadline,expired};

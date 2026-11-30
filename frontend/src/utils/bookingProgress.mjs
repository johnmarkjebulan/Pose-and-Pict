import {photoStage} from './photoRelease.mjs';
export function bookingProgress(a){
 if(!a)return null;
 const s=a.status;
 const exception={cancelled:'Booking cancelled',rejected:'Booking rejected',no_show:'Marked as no-show',cancellation_requested:'Cancellation request under review',reschedule_requested:'Reschedule request under review'}[s];
 if(exception)return {exception,steps:[]};
 const paid=['verified','fully_paid'].includes(a.payment_status)&&Number(a.total_price)>0&&Math.round(Number(a.amount_paid||0)*100)>=Math.round(Number(a.total_price)*100);
 const confirmed=['confirmed','rescheduled','checked_in','waiting','now_serving','completed'].includes(s);
 const checked=['checked_in','waiting','now_serving','completed'].includes(s);
 const stage=photoStage(a),finished=s==='completed',released=stage==='photos_released';
 const steps=[['Booking submitted',true],['Booking confirmed',confirmed],['Payment verified',paid],['Checked in',checked],['Taking pictures',finished],['Preparing photos',released],['Photos released',released]].map(([label,done])=>({label,done,active:false}));
 const active=finished?(released?-1:stage==='photo_processing'?5:-1):s==='now_serving'?4:checked?-1:!confirmed?1:!paid?2:3;
 if(active>=0)steps[active].active=true;
 return {steps,legacy:finished&&!stage,waiting:['checked_in','waiting'].includes(s)};
}

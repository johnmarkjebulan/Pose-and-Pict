// Actual completion time, never the scheduled end. No persistent override state.
function preparationState(rows,settings,now=Date.now()) {
  const minutes=[0,5,10,15].includes(settings.preparation_buffer_minutes)?settings.preparation_buffer_minutes:5;
  const completed=rows.filter(row=>row.status==='completed').map(row=>({id:String(row.id),end:new Date(row.service_end_at||'').getTime()})).filter(row=>Number.isFinite(row.end)).sort((a,b)=>b.end-a.end||a.id.localeCompare(b.id));
  const last=completed[0];
  const readyAt=last?last.end+minutes*60000:0;
  const active=minutes>0 && readyAt>now;
  return {minutes,readyAt,active,token:active?last.id+':'+last.end+':'+minutes:null};
}
function preparationDecision(rows,settings,now,role,token) {
  const state=preparationState(rows,settings,now);
  if(token!=null && role!=='admin')return {error:'Only an Admin may override preparation.',overridden:false};
  if(!state.active)return {error:null,overridden:false};
  if(role==='admin' && typeof token==='string' && token===state.token)return {error:null,overridden:true};
  return {error:'Preparation buffer from the previous session is still active.',overridden:false};
}
module.exports={preparationState,preparationDecision};

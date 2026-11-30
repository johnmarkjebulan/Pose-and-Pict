const {PROCESSING}=require('./photoReleasePolicy');
// While stage is photo_processing, last_updated_by is the current responsible operator.
// The separate activity log records every handoff actor; released rows retain their release actor.
function workload(users,active,processing,assigned){
 return users.map(u=>{const shoot=active.filter(a=>a.checked_in_by===u.id);const jobs=processing.filter(w=>w.last_updated_by===u.id);const planned=assigned.filter(w=>w.assigned_staff_id===u.id).length;return {id:u.id,name:u.name,role:u.role,status:shoot.length?'taking_pictures':jobs.length?'preparing_photos':'no_active_task',photography:shoot.length,processing:jobs.length,assignedToday:planned};}).sort((a,b)=>Number(a.status!=='no_active_task')-Number(b.status!=='no_active_task')||a.assignedToday-b.assignedToday||String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id)));
}
function handoffError({appointment,workflow,user,target,requested,active,expectedOwner}){
 if(!['admin','staff'].includes(user?.role))return 'Staff access required.';
 if(appointment?.status!=='completed'||workflow?.stage!==PROCESSING||workflow?.released_at)return 'Only pending photo processing can be reassigned.';
 const owner=workflow.last_updated_by||null;
 if(expectedOwner!==owner)return 'Processing assignment changed. Refresh and try again.';
 if(user.role==='staff'&&(requested!==user.id||(owner&&owner!==user.id)))return 'Ask an Admin to transfer this processing job.';
 if(requested!==null&&(!target||target.id!==requested||!target.is_active||!['admin','staff'].includes(target.role)))return 'Choose an active team member.';
 if(requested!==null&&active.some(a=>a.checked_in_by===requested))return 'This operator is taking pictures. Choose another operator.';
 return null;
}
function startWorkloadError(processing){return processing.length?'Finish or hand off your pending photo processing before starting photography.':null;}
function releaseWorkloadError(active,actor){return active.some(a=>a.checked_in_by===actor)?'Finish your active photography session before confirming photo release. Ask another available team member.':null;}
module.exports={workload,handoffError,startWorkloadError,releaseWorkloadError};

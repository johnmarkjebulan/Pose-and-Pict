const PROCESSING='photo_processing',RELEASED='photos_released';
function publicPhotoStage(appt,workflow){if(appt?.status!=='completed')return null;if(workflow?.stage===PROCESSING)return PROCESSING;if(workflow?.stage===RELEASED&&workflow.released_at)return RELEASED;return null;}
function releaseError(appt,workflow,user,confirmed){if(!['admin','staff'].includes(user?.role))return 'Staff access required.';if(confirmed!==true)return 'Confirm that the customer received the photos.';if(appt?.status!=='completed')return 'Finish photography before releasing photos.';if(workflow?.stage===RELEASED||workflow?.released_at)return 'Photos have already been released.';if(workflow?.stage!==PROCESSING)return 'No pending photo processing record.';return null;}
function canReview(appt,workflow){return appt?.status==='completed'&&workflow?.stage!==PROCESSING;}
module.exports={PROCESSING,RELEASED,publicPhotoStage,releaseError,canReview};

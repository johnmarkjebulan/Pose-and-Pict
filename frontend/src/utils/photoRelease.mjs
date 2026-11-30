export function photoStage(a){if(a?.status!=='completed')return null;const s=a.photo_stage||a.photoWorkflow?.stage;return s==='photo_processing'?'photo_processing':s==='photos_released'&&(a.photos_released_at||a.photoWorkflow?.released_at)?'photos_released':null;}
export const isProcessing=a=>photoStage(a)==='photo_processing';
export const isServiceComplete=a=>a?.status==='completed'&&!isProcessing(a);
export const displayStatus=a=>isProcessing(a)?'photo_processing':photoStage(a)==='photos_released'?'photos_released':a?.status;

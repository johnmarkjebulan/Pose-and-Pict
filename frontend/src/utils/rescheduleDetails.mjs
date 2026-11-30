export function rescheduleDetails(value) {
  try { const p=JSON.parse(value); if(p && p.version==='pose-reschedule-v1' && typeof p.reason==='string') return p; } catch {}
  return {reason:typeof value==='string'?value:''};
}

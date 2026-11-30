export function numberValue(value,{min=0,max=2147483647,decimal=false,optional=false}={}){
 const s=String(value??'').trim();if(!s)return optional?0:null;
 const pattern=decimal===true?/^-?\d+(?:\.\d{1,2})?$/:decimal==='coordinate'?/^-?\d+(?:\.\d+)?$/:/^-?\d+$/;
 if(!pattern.test(s))return null;const n=Number(s);return Number.isFinite(n)&&n>=min&&n<=max&&(decimal||Number.isSafeInteger(n))?n:null;
}
export function parseTypedTime(value){
 const s=String(value??'').trim().toUpperCase();const m=/^(\d{1,2}):(\d{2})(?::00)?(?:\s*(AM|PM))?$/.exec(s);if(!m)return null;
 let h=Number(m[1]),min=Number(m[2]);if(min>59)return null;if(m[3]){if(h<1||h>12)return null;h=h%12+(m[3]==='PM'?12:0);}else if(h>23)return null;
 return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');
}
export function timeDisplay(value){const s=parseTypedTime(value);if(!s)return String(value??'');const h=Number(s.slice(0,2));return (h%12||12)+s.slice(2)+' '+(h<12?'AM':'PM');}
export function matchAvailableTime(value,slots){const t=parseTypedTime(value);if(!t)return null;return slots.find(s=>s.available!==false&&parseTypedTime(s.time)===t)?.time??null;}

import {useEffect,useRef,useState} from 'react';
import {parseTypedTime,timeDisplay,matchAvailableTime} from '../../utils/smartInputs.mjs';
// Keep the text as entered while editing. Save handlers normalize it to HH:MM.
export default function EditableTime({value,onChange,disabled=false,className='',label='Time'}){
 const [draft,setDraft]=useState(()=>timeDisplay(value));const emitted=useRef(value);
 useEffect(()=>{if(value!==emitted.current){emitted.current=value;setDraft(timeDisplay(value));}},[value]);
 function change(raw){setDraft(raw);emitted.current=raw;onChange(raw);}
 const parsed=parseTypedTime(draft);
 return <div className="min-w-0 space-y-1"><input type="text" aria-label={label} value={draft} disabled={disabled} onChange={e=>change(e.target.value)} onBlur={()=>{if(parsed)setDraft(timeDisplay(parsed));}} placeholder="2:00 PM" className={className} aria-invalid={!!draft&&!parsed}/>{!disabled&&draft&&!parsed&&<p className="text-xs text-red-600" role="alert">Use HH:MM AM/PM (e.g. 2:30 PM).</p>}</div>;
}
// Only select a slot actually returned by the availability API. Existing picker stays.
export function SlotTimeEntry({slots,onSelect,disabled=false,label='Type available time'}){
 const [draft,setDraft]=useState('');const [error,setError]=useState('');
 function apply(){const match=matchAvailableTime(draft,slots);if(!match){setError('Choose an available time from the slots below.');return;}onSelect(match);setDraft(timeDisplay(match));setError('');}
 return <div className="space-y-1 mb-2"><label className="block text-xs text-gray-500">{label}</label><div className="flex flex-wrap gap-2"><input type="text" aria-label={label} placeholder="2:00 PM" value={draft} disabled={disabled} onChange={e=>{setDraft(e.target.value);setError('');onSelect('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!disabled)apply();}}} className="flex-1 min-w-[100px] border rounded-lg px-3 py-2 text-sm bg-white"/><button type="button" disabled={disabled||!draft.trim()} onClick={apply} className="border rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40">Use Time</button></div>{error&&<p role="alert" className="text-xs text-red-600">{error}</p>}</div>;
}

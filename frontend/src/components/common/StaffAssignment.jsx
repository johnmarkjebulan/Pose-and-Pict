import PersonAvatar from "./PersonAvatar";
import { useEffect, useState } from 'react';
import { appointmentsApi, usersApi } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';

const assignable = ['confirmed', 'rescheduled', 'checked_in', 'waiting'];
export const assignedStaffName = appointment => appointment.photoWorkflow?.photographer?.name || (appointment.photoWorkflow?.assigned_staff_id ? 'Unavailable operator' : 'Unassigned');
export const assignedTo = (appointment, staffId) => Boolean(staffId && appointment.photoWorkflow?.assigned_staff_id === staffId);

export function useStaffOptions(enabled = true, refreshRef = null) {
  const [state, setState] = useState({ staff: [], loading: enabled, error: '' });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () => Promise.all([usersApi.getAll('admin'),usersApi.getAll('staff')]).then(groups => {
      const staff=groups.flat();
      if (live) setState({ staff: staff.filter(s => s.is_active), loading: false, error: '' });
      return true;
    }).catch(e => { if (live) setState(old => ({ ...old, loading: false, error: e.message || 'Could not load operators.' })); return false; });
    if(refreshRef)refreshRef.current=load;load();
    const interval = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => { live = false; if(refreshRef)refreshRef.current=null; clearInterval(interval); };
  }, [enabled]);
  return state;
}

export default function StaffAssignment({ appointment, options, onChanged, operatorState = null }) {
  const { toast } = useToast();
  const current = appointment.photoWorkflow?.assigned_staff_id || '';
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setSelected(current); }, [appointment.id, current]);
  const [availability,setAvailability]=useState(null);
  useEffect(()=>{if(!assignable.includes(appointment.status)) return;let live=true;const load=()=>appointmentsApi.staffAvailability(appointment.id).then(rows=>{if(live)setAvailability(rows);}).catch(()=>{if(live)setAvailability(null);});load();const timer=setInterval(()=>{if(!document.hidden)load();},30000);return()=>{live=false;clearInterval(timer);};},[appointment.id,appointment.date,appointment.time,appointment.status]);
  if (!assignable.includes(appointment.status)) return <p className="text-xs text-gray-500 mt-2">Assigned Operator: {current && <PersonAvatar id={current} name={assignedStaffName(appointment)} size={24}/>} {assignedStaffName(appointment)}</p>;
  const { staff, loading, error } = options;
  const suggested=operatorState?.known?operatorState.operators.find(o=>['admin','staff'].includes(o.role)&&o.status==='no_active_task'&&availability?.some(x=>x.id===o.id&&x.available===true)):null;
  async function save() {
    if (saving || selected === current) return;
    setSaving(true);
    try {
      const updated = await appointmentsApi.assignStaff(appointment.id, selected || null);
      toast(selected ? 'Operator assignment saved.' : 'Operator assignment removed.', 'success');
      onChanged?.(updated);
      window.dispatchEvent(new Event('pose:session-changed'));
    } catch (e) { toast(e.message || 'Unable to save operator assignment.', 'error'); }
    finally { setSaving(false); }
  }
  return <div className="border-t border-gray-200 pt-3 mt-3 space-y-2" onClick={e => e.stopPropagation()}>
    <label className="block text-xs font-medium"><span className="flex items-center gap-2">{selected && <PersonAvatar id={selected} name={staff.find(s=>s.id===selected)?.name || assignedStaffName(appointment)} size={28}/>} Assigned Operator</span>
      <select value={selected} onChange={e => setSelected(e.target.value)} disabled={saving || loading || !!error} className="block mt-1 w-full rounded-lg border border-gray-300 px-2 py-2 text-xs">
        <option value="">Unassigned</option>
        {current && !staff.some(s => s.id === current) && <option value={current} disabled>{assignedStaffName(appointment)} (inactive or unavailable)</option>}
        {staff.map(s => {const info=availability?.find(x=>x.id===s.id);return <option key={s.id} value={s.id} disabled={info?.available===false && s.id!==current}>{s.name} ({s.role === "admin" ? "Admin" : "Staff"}) — {info?.availability || "Availability not checked"}</option>;})}
      </select>
    </label>
    {suggested&&<p className="text-xs text-gray-500">Suggested: {suggested.name} · no active task, available for this slot. Confirm physical availability.</p>}
    {error ? <p className="text-xs text-red-500" role="alert">{error}</p> : !loading && !staff.length ? <p className="text-xs text-gray-500">No active operator accounts available.</p> : null}
    <button type="button" onClick={save} disabled={saving || loading || !!error || selected === current} className="w-full rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40">{saving ? 'Saving…' : selected ? 'Assign Operator' : 'Remove Assignment'}</button>
  </div>;
}

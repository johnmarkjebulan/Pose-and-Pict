import EditableTime from "../../components/common/EditableTime";
import { slotStatus } from "../../utils/scheduleStatus.mjs";
import {parseTypedTime} from "../../utils/smartInputs.mjs";
import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { useContentFade } from "../../utils/useContentFade";
import { useEffect, useMemo, useState, useRef } from "react";
import { useToast } from "../../contexts/ToastContext";
import { availabilityApi, schedulesApi } from "../../services/api";
import { studioToday } from "../../utils/date";


export default function AdminSchedules() {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState(studioToday());
  const [availability, setAvailability] = useState(null);
  const [overrides, setOverrides] = useState([]);
  const [daySaving,setDaySaving]=useState(false);
  const [loading, setLoading] = useState(true);
  const [slotSaving,setSlotSaving]=useState(false);
  const [lastUpdated,setLastUpdated]=useState(null);
  const loadSequence=useRef(0);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [newTime, setNewTime] = useState("09:00");
  const [newCapacity, setNewCapacity] = useState(3);
  const [newBlocked, setNewBlocked] = useState(false);

  const overrideByTime = useMemo(
    () => new Map(overrides.map((item) => [item.time, item])),
    [overrides]
  );

  const loadSchedules = async (manual=false) => {
    const seq=++loadSequence.current;
    setLoading(true);
    try {
      const [availabilityData, overrideData] = await Promise.all([
        availabilityApi.getDate(selectedDate),
        schedulesApi.getAll(selectedDate),
      ]);
      if(seq!==loadSequence.current)return false;
      setAvailability(availabilityData);
      setOverrides(overrideData || []);
      setLastUpdated(new Date());
      if(manual)toast("Schedules refreshed.","success");
      return true;
    } catch (err) {
      if(seq!==loadSequence.current)return;
      toast(err.message || "Failed to load studio availability.", "error");
      setAvailability(null);
      setOverrides([]);setLastUpdated(null);return false;
    } finally {
      if(seq===loadSequence.current)setLoading(false);
    }
  };

  useEffect(() => {
    setLastUpdated(null);setAvailability(null);setOverrides([]);loadSchedules();
    return ()=>{loadSequence.current++;};
  }, [selectedDate]);

  async function reopenDay(){
    if(!availability?.whole_day_blocked || availability.date!==selectedDate)return;
    setDaySaving(true);try{await schedulesApi.setWholeDay(selectedDate,false);toast("Date reopened.","success");await loadSchedules();}catch(e){toast(e.message||"Could not update date.","error");}finally{setDaySaving(false);}
  }
  const resetForm = () => {
    setEditingId(null);
    setNewTime("09:00");
    setNewCapacity(3);
    setNewBlocked(false);
    setShowForm(false);
  };

  const openNewOverride = () => {
    if (showForm && !editingId) {
      resetForm();
      return;
    }
    setEditingId(null);
    setNewTime("09:00");
    setNewCapacity(availability?.slot_capacity || 3);
    setNewBlocked(false);
    setShowForm(true);
  };

  const saveOverride = async () => {
    const capacity = 1;
    const normalizedTime=parseTypedTime(newTime);
    if (!normalizedTime || !Number.isInteger(capacity) || capacity < 1) {
      toast("Enter a valid time and capacity.", "error");
      return;
    }
    try {
      if (editingId) {
        await schedulesApi.update(editingId, { blocked: newBlocked });
        toast("Schedule override updated.", "success");
      } else {
        const existing = overrideByTime.get(normalizedTime);
        if (existing) {
          await schedulesApi.update(existing.id, { blocked: newBlocked });
          toast("Existing override updated.", "success");
        } else {
          await schedulesApi.create({
            date: selectedDate,
            time: normalizedTime,
            max_capacity: capacity,
            blocked: newBlocked,
          });
          toast("Schedule override created.", "success");
        }
      }
      resetForm();
      await loadSchedules();
    } catch (err) {
      toast(err.message || "Failed to save schedule override.", "error");
    }
  };

  const toggleBlock = async (slot) => {
    try {
      const existing = overrideByTime.get(slot.time);
      if (existing) {
        await schedulesApi.update(existing.id, { blocked: !slot.blocked });
      } else {
        await schedulesApi.create({
          date: selectedDate,
          time: slot.time,
          max_capacity: slot.capacity,
          blocked: true,
        });
      }
      toast(slot.blocked ? "Slot unblocked." : "Slot blocked.", "success");
      await loadSchedules();
    } catch (err) {
      toast(err.message || "Failed to update slot.", "error");
    }
  };

  const editOverride = (slot) => {
    const existing = overrideByTime.get(slot.time);
    if (!existing) {
      setEditingId(null);
    } else {
      setEditingId(existing.id);
    }
    setNewTime(slot.time);
    setNewCapacity(slot.capacity);
    setNewBlocked(Boolean(slot.blocked));
    setShowForm(true);
  };

  const resetOverride = async (slot) => {
    const existing = overrideByTime.get(slot.time);
    if (!existing) return;
    if (!window.confirm(`Reset ${formatTime12(slot.time)} to the default Settings rules?`)) return;
    try {
      await schedulesApi.delete(existing.id);
      toast("Schedule override removed. Default rules restored.", "success");
      await loadSchedules();
    } catch (err) {
      toast(err.message || "Failed to reset schedule override.", "error");
    }
  };

  const changeVisibility=async(time,removed)=>{
    if(slotSaving||loading||availability?.date!==selectedDate)return;
    if(!window.confirm((removed?'Remove':'Restore')+' '+formatTime12(time)+' for '+selectedDate+'? Existing bookings will not be deleted.'))return;
    setSlotSaving(true);try{await schedulesApi.setSlotVisibility(selectedDate,time,removed);const refreshed=await loadSchedules();toast(refreshed?(removed?'Time removed.':'Time restored.'):'Change saved. Refresh the calendar to confirm.','success');}catch(e){toast(e.message||'Unable to change time slot.','error');}finally{setSlotSaving(false);}
  };
  const removedSlots=overrides.filter(s=>s.time.startsWith('DEL:')).map(s=>s.time.slice(4)).sort();
  const formattedDate = new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const slots = availability?.date===selectedDate ? (availability.slots || []) : [];
  const calendarFade = useContentFade(`${selectedDate}:${loading}`, 320);

  return (
    <div className="animate-fade-in max-w-5xl">
      <div className="mb-6 sm:mb-8">
        <h1 className="font-display text-2xl font-semibold text-gray-900">Booking Calendar</h1>
        <p className="text-gray-500 text-sm mt-1">
          One reservation per start time. Availability uses the shortest active package; longer packages may need more time. Completed bookings still count toward the daily capacity when enabled.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <input
          type="date"
          value={selectedDate}
          disabled={daySaving||slotSaving}
          onChange={(e) => { setSelectedDate(e.target.value); resetForm(); }}
          className="w-full sm:w-auto bg-white border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-2.5 rounded-xl text-sm outline-none"
        />
        <button
          onClick={openNewOverride}
          className="w-full sm:w-auto bg-gray-900 hover:bg-gray-800 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors"
        >
          {showForm && !editingId ? "Close Override Form" : "+ Add Special Override"}
        </button>
        <button type="button" disabled={loading||slotSaving||daySaving} onClick={()=>loadSchedules(true)} className="border rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50">{loading?"Refreshing…":"Refresh"}</button>
        {availability?.whole_day_blocked && <button type="button" disabled={loading||daySaving||availability.date!==selectedDate} onClick={reopenDay} className="border rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{daySaving?"Saving…":"Reopen date"}</button>}
      </div>

      {availability?.whole_day_blocked && <p className="mb-4 text-sm font-semibold">Entire date blocked. Slot overrides are preserved and will resume when reopened.</p>}
      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-4 sm:p-5 mb-6">
          <h3 className="font-semibold text-gray-900 text-sm mb-4">{editingId ? "Edit override" : "Special override"} — {selectedDate}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="text-gray-500 text-xs block mb-1">Time</label>
              <EditableTime label="Schedule override time"
                value={newTime}
                disabled={Boolean(editingId)}
                onChange={setNewTime}
                className="w-full bg-white border border-gray-200 focus:border-gray-400 disabled:bg-gray-100 disabled:text-gray-500 text-gray-900 px-4 py-2.5 rounded-lg text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-gray-500 text-xs block mb-1">Max Capacity</label>
              <input
                type="number"
                value={1}
                disabled
                min={1}
                max={100}
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 px-3 py-2.5 rounded-lg text-sm outline-none"
              />
            </div>
            <label className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-gray-700">
              <input type="checkbox" checked={newBlocked} onChange={(e) => setNewBlocked(e.target.checked)} />
              Block this time
            </label>
            <button
              onClick={saveOverride}
              className="bg-gray-900 hover:bg-gray-800 text-white font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors"
            >
              {editingId ? "Update Override" : "Save Override"}
            </button>
          </div>
        </div>
      )}

      {availability && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">Daily Capacity</p>
            <p className="text-xl font-semibold text-gray-900 mt-1">{availability.daily_limit_enabled === false ? "No fixed limit" : availability.daily_capacity}</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">Bookings Counted</p>
            <p className="text-xl font-semibold text-gray-900 mt-1">{availability.daily_booked}</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">Remaining Daily Capacity</p>
            <p className="text-xl font-semibold text-gray-900 mt-1">{availability.daily_limit_enabled === false ? "By time availability" : availability.daily_remaining}</p>
          </div>
        </div>
      )}

      {lastUpdated&&<p className="text-xs text-gray-500 mb-2">Last updated: {lastUpdated.toLocaleTimeString('en-PH',{timeZone:'Asia/Manila'})}</p>}
      {removedSlots.length>0&&<div className="bg-white border rounded-xl p-4 mb-4"><h3 className="font-semibold text-sm">Removed time slots</h3><p className="text-xs text-gray-500 my-2">Hidden from the customer calendar until restored. Restoring follows current operating rules.</p><div className="flex flex-wrap gap-2">{removedSlots.map(time=><button type="button" key={time} disabled={slotSaving||loading} onClick={()=>changeVisibility(time,false)} className="border rounded-lg px-3 py-2 text-xs disabled:opacity-50">Restore {formatTime12(time)}</button>)}</div></div>}
      <div ref={calendarFade} className="bg-white rounded-2xl border border-gray-200 card-shadow overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <p className="text-gray-900 font-semibold text-sm">{formattedDate}</p>
          <p className="text-gray-500 text-xs mt-0.5">
            {availability?.closed ? (availability.reason || "Studio closed.") : `${slots.length} generated slot${slots.length !== 1 ? "s" : ""}`}
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading studio availability...</div>
        ) : slots.length === 0 ? (
          <div className="p-10 text-center text-gray-400 text-sm">
            No available schedule is generated for this date. You can create a special opening override above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  {['Time', 'Capacity', 'Booked', 'Remaining', 'Source', 'Status', 'Actions'].map((heading) => (
                    <th key={heading} className="text-left text-gray-500 text-xs uppercase tracking-wider px-4 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot) => {
                  const status = slotStatus(slot);
                  return (
                    <tr key={slot.time} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/60">
                      <td className="px-4 py-4 font-mono text-gray-900 font-semibold">{formatTime12(slot.time)}</td>
                      <td className="px-4 py-4 text-gray-600">{slot.capacity}</td>
                      <td className="px-4 py-4 text-gray-600">{slot.booked}</td>
                      <td className="px-4 py-4 text-gray-600">{slot.remaining}</td>
                      <td className="px-4 py-4">
                        <span className="text-xs font-medium text-gray-600 capitalize">{slot.source}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex border rounded-full px-2.5 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button disabled={availability?.whole_day_blocked} onClick={() => toggleBlock(slot)} className="text-xs border border-gray-200 hover:border-gray-400 px-2.5 py-1.5 rounded-lg">
                            {slot.blocked ? "Unblock" : "Block"}
                          </button>
                          <button onClick={() => editOverride(slot)} className="text-xs border border-gray-200 hover:border-gray-400 px-2.5 py-1.5 rounded-lg">
                            Edit
                          </button>
                          <button type="button" disabled={slotSaving||loading||slot.booked>0} onClick={()=>changeVisibility(slot.time,true)} className="text-xs border border-red-200 text-red-600 px-2.5 py-1.5 rounded-lg disabled:opacity-40">Delete</button>
                          {slot.source === 'override' && (
                            <button onClick={() => resetOverride(slot)} className="text-xs border border-red-200 text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg">
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}

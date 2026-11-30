import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { useContentFade } from "../../utils/useContentFade";
import PersonAvatar from "../../components/common/PersonAvatar";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { appointmentsApi } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { assignedStaffName, assignedTo } from "../../components/common/StaffAssignment";
import { StatusBadge } from "../../components/common/StatusBadge";
export default function StaffAppointments() {
  const {user} = useAuth();
  const [mine, setMine] = useState(true);
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const reload = () => appointmentsApi.getAll().then(setRows).catch(console.error);
    reload();
    const id = setInterval(() => { if (!document.hidden) reload(); }, 20000);
    window.addEventListener("pose:session-changed", reload);
    return () => {clearInterval(id);window.removeEventListener("pose:session-changed",reload);};
  }, []);
  const listFade = useContentFade(mine, 320);
  const filtered = rows.filter(a => !mine || assignedTo(a,user?.id));
  return <div className="max-w-6xl mx-auto">
    <div className="flex flex-wrap justify-between items-center gap-3 mb-5"><div><h1 className="text-2xl font-semibold">My Assigned Sessions</h1><p className="text-sm text-gray-500 mt-1">View live session status and scan client booking QR codes.</p></div>
      <Link to="/staff/clients" className="text-sm underline">Client directory</Link><Link to="/staff/queue" className="rounded-xl bg-gray-900 text-white text-sm font-semibold px-5 py-3">Open Queue</Link></div>
    <label className="flex items-center gap-2 text-sm mb-3"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/> My assigned sessions only</label>
    <div ref={listFade} className="bg-white border rounded-2xl overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{['Tracking','Client','Date','Time','Package','Assigned Staff','Status'].map((h)=><th key={h} className="text-left p-3">{h}</th>)}</tr></thead>
    <tbody>{filtered.map((a)=><tr key={a.id} className="border-t"><td className="p-3 font-mono">{a.tracking_number}</td><td className="p-3"><span className="flex items-center gap-2"><PersonAvatar id={a.client?.id || a.client_id} name={a.client?.name}/>{a.client?.name||'—'}</span></td><td className="p-3">{a.date}</td><td className="p-3">{formatTime12(a.time)}</td><td className="p-3">{a.package?.name||'—'}</td><td className="p-3">{assignedStaffName(a)}{assignedTo(a,user?.id)?" (You)":""}</td><td className="p-3"><StatusBadge status={a.status}/></td></tr>)}{!filtered.length&&<tr><td colSpan={7} className="p-6 text-center text-gray-500">No appointments found.</td></tr>}</tbody></table></div>
  </div>;
}

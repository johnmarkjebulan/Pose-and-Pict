import { useEffect, useState } from "react";
import { useContentFade } from "../../utils/useContentFade";
import { useLocation } from "react-router-dom";
import Reports from "./Reports";
import { analyticsApi } from "../../services/api";
import { studioToday, studioMonthStart } from "../../utils/date";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const ACCENT = "#d6ae98";
const tick = { fill: "#b7ada8", fontSize: 11 };
const tooltipStyle = { backgroundColor: "#272223", border: "1px solid #4a4040", borderRadius: "8px", color: "#f4efec", fontSize: 12 };
const peso = value => Number(value || 0).toLocaleString("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 });
const dateLabel = value => new Date(`${value.length === 7 ? value + "-01" : value}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", ...(value.length === 7 ? { year: "2-digit" } : { day: "numeric" }), timeZone: "UTC" });
const inputClass = "bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 w-full";
function StatCard({ label, value, sub }) {
  return <div className="bg-white rounded-xl border border-gray-200 card-shadow p-5 min-w-0"><p className="text-gray-500 text-sm">{label}</p><p className="font-display text-2xl font-semibold text-gray-900 break-words mt-2">{value}</p><p className="text-gray-400 text-xs mt-1">{sub}</p></div>;
}
function Panel({ title, sub, children }) {
  return <section className="bg-white rounded-2xl border border-gray-200 card-shadow p-4 sm:p-6 min-w-0"><h2 className="font-semibold text-gray-900 text-sm">{title}</h2><p className="text-gray-500 text-xs mt-1 mb-5">{sub}</p>{children}</section>;
}
function CountChart({data,field,name,color}) {
  if(!data.some(row=>typeof row[field]==="number"))return <p className="text-sm text-gray-500">Metric unavailable. Refresh after the backend update.</p>;
  return <ResponsiveContainer width="100%" height={240}><BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#3c3334"/><XAxis dataKey="date" tick={tick} tickFormatter={dateLabel} minTickGap={20}/><YAxis tick={tick} allowDecimals={false} width={42}/><Tooltip contentStyle={tooltipStyle} labelFormatter={dateLabel} formatter={v=>[v,name]}/><Bar dataKey={field} name={name} fill={color} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>;
}
export default function AdminAnalytics() {
  const location=useLocation();
  const [showExport,setShowExport]=useState(()=>new URLSearchParams(window.location.search).has("export"));
  useEffect(()=>{if(new URLSearchParams(location.search).has("export"))setShowExport(true);},[location.search]);
  const [draft, setDraft] = useState(() => ({ from: studioMonthStart(), to: studioToday() }));
  const [applied, setApplied] = useState(draft);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [loading, setLoading] = useState(true);
  const resultsFade = useContentFade(`${applied.from}:${applied.to}:${loading}`, 350);
  useEffect(() => {
    let alive = true;
    setLoading(true); setData(null); setError("");
    analyticsApi.get(applied).then(d => { if (alive) setData(d); }).catch(e => { if (alive) setError(e.message || "Failed to load analytics."); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [applied]);
  function filter(e) {
    e.preventDefault();
    if (!draft.from || !draft.to || draft.from > draft.to) { setValidation("Select a valid date range."); return; }
    setValidation(""); setApplied({ ...draft });
  }
  return <div className="animate-fade-in space-y-6">
    <div><h1 className="font-display text-2xl font-semibold text-gray-900">Analytics</h1><p className="text-gray-500 text-sm mt-1">Review essential studio performance within your selected dates.</p></div>
    <form onSubmit={filter} className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap gap-3 items-end">
      <label className="flex-1 min-w-[140px] text-xs font-medium text-gray-500">From<input aria-label="From date" className={inputClass + " mt-1"} type="date" required value={draft.from} max={draft.to || undefined} onChange={e => setDraft(p => ({ ...p, from: e.target.value }))} /></label>
      <label className="flex-1 min-w-[140px] text-xs font-medium text-gray-500">To<input aria-label="To date" className={inputClass + " mt-1"} type="date" required value={draft.to} min={draft.from || undefined} onChange={e => setDraft(p => ({ ...p, to: e.target.value }))} /></label>
      <button type="submit" className="px-6 py-2.5 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-sm font-semibold">Apply Filter</button>
      {validation && <p role="alert" className="w-full text-red-600 text-xs">{validation}</p>}
    </form>
    <button type="button" onClick={()=>setApplied({...applied})} disabled={loading} className="border rounded-xl px-4 py-2 text-sm font-semibold mr-2 cursor-pointer disabled:opacity-50">{loading?"Refreshing…":"Refresh"}</button>
    <button type="button" onClick={()=>setShowExport(v=>!v)} className="border rounded-xl px-4 py-2 text-sm font-semibold">{showExport?"Hide report export":"Export Report"}</button>
    {showExport && <div className="pp-content-enter"><Reports key={`${applied.from}:${applied.to}`} initialRange={applied} /></div>}
    {loading && <p role="status" className="text-center text-gray-400 py-16 text-sm">Loading analytics…</p>}
    {error && <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error} <button onClick={() => setApplied({ ...applied })} className="underline ml-2">Retry</button></div>}
    {data && <div ref={resultsFade} className="space-y-6">
      <p className="text-xs text-gray-400">Showing {data.from} to {data.to} · Philippine time · inclusive dates</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Appointments" value={data.totalAppts} sub="Scheduled within selected dates" />
        <StatCard label="Completed Appointments" value={data.completedAppts} sub="Completed sessions" />
        <StatCard label="Verified Revenue" value={peso(data.totalRevenue)} sub="Payments verified in selected dates" />
      </div>
      <div className="grid grid-cols-1 gap-5">
        <Panel title="Revenue Trend" sub={`${data.granularity === "month" ? "Monthly" : "Daily"} verified payments by verification date`}>
          <ResponsiveContainer width="100%" height={240}><BarChart data={data.daily}><CartesianGrid strokeDasharray="3 3" stroke="#3c3334"/><XAxis dataKey="date" tick={tick} tickFormatter={dateLabel} minTickGap={20}/><YAxis tick={tick} tickFormatter={v => `₱${Number(v).toLocaleString("en-PH")}`} width={80}/><Tooltip contentStyle={tooltipStyle} labelFormatter={dateLabel} formatter={v => [peso(v), "Verified revenue"]}/><Bar dataKey="revenue" fill={ACCENT} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>
        </Panel>
      </div>
      <Panel title="Total Appointments" sub="Scheduled appointments by date, all statuses"><CountChart data={data.daily} field="appointments" name="Appointments" color={ACCENT}/></Panel>
      <Panel title="Completed Appointments" sub="Completed photography sessions by appointment date"><CountChart data={data.daily} field="completed" name="Completed" color="#83b69a"/></Panel>
      <Panel title="Cancelled Appointments" sub="Cancelled bookings by appointment date"><CountChart data={data.daily} field="cancelled" name="Cancelled" color="#c58e86"/></Panel>
      <Panel title="Package Performance" sub="Bookings excluding cancelled, rejected and no-show appointments">
        {data.packageData.length ? <div className="space-y-4">{data.packageData.map(p => <div key={p.id}><div className="flex justify-between gap-3 text-sm mb-2"><span className="text-gray-700 break-words">{p.name}</span><span className="text-gray-900 font-semibold shrink-0">{p.bookings}</span></div><div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ background: ACCENT, width: `${p.bookings / data.packageData[0].bookings * 100}%` }}/></div></div>)}</div> : <p className="text-gray-400 text-sm py-8 text-center">No package bookings within the selected dates.</p>}
      </Panel>
    </div>}
  </div>;
}

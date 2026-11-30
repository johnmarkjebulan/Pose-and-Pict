import { useEffect, useState } from "react";
import { useContentFade } from "../../utils/useContentFade";
import { useLocation } from "react-router-dom";
import Reports from "./Reports";
import { analyticsApi } from "../../services/api";
import { studioToday, studioMonthStart } from "../../utils/date";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

const ACCENT = "#d6ae98";
const tick = { fill: "#b7ada8", fontSize: 11 };
const tooltipStyle = { backgroundColor: "#272223", border: "1px solid #4a4040", borderRadius: "8px", color: "#f4efec", fontSize: 12 };
const peso = value => Number(value || 0).toLocaleString("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 });
const inputClass = "bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 w-full";
function StatCard({ label, value, sub }) {
  return <div className="bg-white rounded-xl border border-gray-200 card-shadow p-5 min-w-0"><p className="text-gray-500 text-sm">{label}</p><p className="font-display text-2xl font-semibold text-gray-900 break-words mt-2">{value}</p><p className="text-gray-400 text-xs mt-1">{sub}</p></div>;
}
function Panel({ title, sub, children }) {
  return <section className="bg-white rounded-2xl border border-gray-200 card-shadow p-4 sm:p-6 min-w-0"><h2 className="font-semibold text-gray-900 text-sm">{title}</h2><p className="text-gray-500 text-xs mt-1 mb-5">{sub}</p>{children}</section>;
}
const packageColors = [ACCENT, "#b6a18d", "#92b4a3", "#b78e9a", "#91abc3", "#c8b57b"];
function PackageRevenueTooltip({ active, payload }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div style={tooltipStyle} className="p-3 space-y-1">
    <p className="font-semibold">{row.label}</p>
    <p>Verified revenue: {peso(row.revenue)}</p>
    <p>Paid bookings: {row.paidBookings}</p>
    <p>Verified payments: {row.paymentCount}</p>
  </div>;
}
function PackageRevenueChart({rows}) {
  if (!Array.isArray(rows)) return <p role="status" className="text-sm text-gray-500 py-8 text-center">Package revenue is unavailable. Update the backend, then refresh.</p>;
  if (!rows.length) return <p className="text-sm text-gray-500 py-8 text-center">No verified payments within the selected dates.</p>;
  const nameCounts = new Map();
  for (const row of rows) nameCounts.set(row.name, (nameCounts.get(row.name) || 0) + 1);
  const data = rows.map((row,i) => ({...row, label: nameCounts.get(row.name) > 1 ? row.name + " (" + String(row.id || "unknown").slice(0,8) + ")" : row.name, color: packageColors[i % packageColors.length]}));
  return <>
    <div className="overflow-x-auto">
      <div style={{minWidth: Math.max(320, data.length * 130)}}>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={data} margin={{top:12,right:12,left:0,bottom:10}} barCategoryGap="30%">
            <CartesianGrid strokeDasharray="3 3" stroke="#3c3334" vertical={false}/>
            <XAxis dataKey="label" tick={tick} interval={0} angle={-18} textAnchor="end" height={75} />
            <YAxis tick={tick} tickFormatter={v => `₱${Number(v).toLocaleString("en-PH")}`} width={86}/>
            <Tooltip content={<PackageRevenueTooltip/>} cursor={{fill:"rgba(214,174,152,0.08)"}}/>
            <Bar dataKey="revenue" name="Verified revenue" maxBarSize={48} radius={[5,5,0,0]}>
              {data.map((row,i)=><Cell key={row.id || "unknown"} fill={row.color}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
    <div className="overflow-x-auto mt-2">
      <table className="w-full text-sm"><thead><tr className="text-xs text-gray-500 border-b"><th className="text-left py-2">Package</th><th className="text-right px-2 py-2">Paid bookings</th><th className="text-right py-2">Revenue</th></tr></thead>
        <tbody>{data.map(row=><tr key={row.id || "unknown"} className="border-b last:border-0"><td className="py-2 break-words"><span className="inline-block w-2.5 h-2.5 rounded-sm mr-2" style={{background:row.color}}/>{row.label}</td><td className="text-right px-2 py-2">{row.paidBookings}</td><td className="text-right whitespace-nowrap py-2 font-semibold">{peso(row.revenue)}</td></tr>)}</tbody>
      </table>
    </div>
    <p className="text-xs text-gray-500 mt-3">Paid bookings are distinct appointments with verified payments in the selected period. Amounts include paid add-ons. Revenue uses verification date; legacy payments without it use their recorded creation date.</p>
  </>;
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
      <Panel title="Revenue by Package" sub="Gross verified payments grouped by package, within the selected dates">
        <PackageRevenueChart rows={data.packageRevenue}/>
      </Panel>
      {Array.isArray(data.peakHours)&&<Panel title="Peak Booking Hours" sub="Scheduled starts excluding cancelled, rejected and no-show bookings, within selected dates (Philippine time)">{data.peakHours.length?<ResponsiveContainer width="100%" height={230}><BarChart data={data.peakHours}><CartesianGrid strokeDasharray="3 3" stroke="#3c3334"/><XAxis dataKey="hour" tick={tick} tickFormatter={h=>((h%12)||12)+(h<12?" AM":" PM")}/><YAxis allowDecimals={false} tick={tick}/><Tooltip contentStyle={tooltipStyle} labelFormatter={h=>((h%12)||12)+(h<12?" AM":" PM")} cursor={{fill:"rgba(214,174,152,0.08)"}}/><Bar dataKey="bookings" name="Bookings" fill={ACCENT} maxBarSize={32} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>:<p className="text-sm text-gray-500">No eligible bookings in this range.</p>}</Panel>}
      {typeof data.noShowAppts==='number'&&<Panel title="Booking Outcomes" sub="Share of all appointments scheduled within the selected dates">{[["Completed",data.completedAppts],["Cancelled",data.cancelledAppts],["No show",data.noShowAppts]].map(([label,count])=><div key={label} className="flex justify-between text-sm py-2 border-b border-gray-200"><span>{label}</span><strong>{count} · {data.totalAppts?(count/data.totalAppts*100).toFixed(1):"0.0"}%</strong></div>)}</Panel>}
      <Panel title="Most Booked Packages" sub="Bookings excluding cancelled, rejected and no-show appointments">
        {data.packageData.length ? <div className="space-y-4">{data.packageData.map(p => <div key={p.id}><div className="flex justify-between gap-3 text-sm mb-2"><span className="text-gray-700 break-words">{p.name}</span><span className="text-gray-900 font-semibold shrink-0">{p.bookings}</span></div><div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ background: ACCENT, width: `${p.bookings / data.packageData[0].bookings * 100}%` }}/></div></div>)}</div> : <p className="text-gray-400 text-sm py-8 text-center">No package bookings within the selected dates.</p>}
      </Panel>
    </div>}
  </div>;
}

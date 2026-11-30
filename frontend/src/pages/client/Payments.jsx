import { useContentFade } from "../../utils/useContentFade";
import { useEffect, useState } from "react";
import { paymentsApi } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";
import { notificationTime } from "../../utils/date";
export default function ClientPayments() {
  const [payments,setPayments]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[status,setStatus]=useState("all"),[receipt,setReceipt]=useState(null),[receiptError,setReceiptError]=useState("");
  const load=async()=>{setLoading(true);setError("");try{setPayments(await paymentsApi.getAll());}catch(e){setError(e.message||"Could not load payment history.");}finally{setLoading(false);}};
  useEffect(()=>{load();const id=setInterval(()=>{if(!document.hidden)paymentsApi.getAll().then(setPayments).catch(()=>{});},15000);return()=>clearInterval(id);},[]);
  useEffect(()=>()=>{if(receipt) URL.revokeObjectURL(receipt.url);},[receipt]);
  async function view(p){setReceiptError("");try{const blob=await paymentsApi.getProof(p.id);setReceipt({url:URL.createObjectURL(blob),name:p.reference_number});}catch(e){setReceiptError(e.message||"Receipt unavailable.");}}
  const listFade = useContentFade(`${status}:${loading}`, 320);
  const rows=payments.filter(p=>(status==="all"||(status==="pending"?["payment_submitted","under_verification","pending_verification"].includes(p.status):p.status===status)));
  return <div className="animate-fade-in"><div className="mb-6"><h1 className="text-2xl font-semibold text-gray-900">My Payments</h1><p className="text-gray-500 text-sm mt-1">View your payment history and verification status.</p></div>
    <section className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-6"><h2 className="font-semibold mb-4">Payment History</h2><div className="flex flex-wrap gap-3 mb-4"><select aria-label="Filter payment status" value={status} onChange={e=>setStatus(e.target.value)} className="border rounded-xl p-2.5 text-sm"><option value="all">All statuses</option><option value="verified">Verified</option><option value="pending">Pending verification</option><option value="rejected">Rejected</option><option value="fully_paid">Fully paid (legacy)</option><option value="partially_paid">Partially paid (legacy)</option></select></div>
    {error&&<p role="alert" className="text-sm text-red-600 mb-4">{error} <button onClick={load} className="underline">Retry</button></p>}{receiptError&&<p role="alert" className="text-sm text-red-600">{receiptError}</p>}
    {loading?<p className="text-sm text-gray-500">Loading payments…</p>:<div ref={listFade} className="min-w-0">
      <div className="md:hidden space-y-3" aria-label="Payment history cards">
        {rows.map(p=><article key={p.id} className="pp-mobile-payment-card bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1"><p className="font-semibold pp-wrap-anywhere">{p.appointment?.tracking_number||"—"}</p><p className="text-xs text-gray-500 pp-wrap-anywhere">{p.appointment?.package?.name||"—"}</p></div>
            <div className="shrink-0 text-right"><p className="font-semibold text-base">₱{Number(p.amount).toLocaleString("en-PH",{minimumFractionDigits:2})}</p><StatusBadge status={p.status}/></div>
          </div>
          <dl className="border-t border-gray-200 pt-3 space-y-2 text-sm">
            <div><dt className="text-xs text-gray-500">Transaction reference</dt><dd className="pp-wrap-anywhere">{p.reference_number||"—"}</dd></div>
            <div><dt className="text-xs text-gray-500">Payment date</dt><dd>{p.payment_date||"—"}</dd></div>
            <div><dt className="text-xs text-gray-500">Submitted (PHT)</dt><dd>{notificationTime(p.created_at||p.createdAt)||"—"}</dd></div>
          </dl>
          <button type="button" onClick={()=>view(p)} className="w-full border border-gray-200 rounded-xl py-3 text-sm font-semibold">View receipt</button>
        </article>)}
      </div>
      <div className="hidden md:block overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-gray-500">{["Tracking / Package","Amount","Reference","Payment date / submitted (PHT)","Status","Receipt"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(p=><tr key={p.id} className="border-b border-gray-100"><td className="p-3"><div className="font-medium">{p.appointment?.tracking_number||"—"}</div><div className="text-xs text-gray-500">{p.appointment?.package?.name||"—"}</div></td><td className="p-3 whitespace-nowrap">₱{Number(p.amount).toLocaleString("en-PH",{minimumFractionDigits:2})}</td><td className="p-3 break-all">{p.reference_number||"—"}</td><td className="p-3"><div>{p.payment_date||"—"}</div><div className="text-xs text-gray-500">{notificationTime(p.created_at)||"—"}</div></td><td className="p-3"><StatusBadge status={p.status}/></td><td className="p-3"><button onClick={()=>view(p)} className="underline text-sm">View receipt</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="text-center text-gray-500 py-8 text-sm">No matching transactions.</p>}</div>}</section>
    {receipt&&<div role="dialog" aria-modal="true" aria-label="Payment receipt" className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4" onClick={()=>setReceipt(null)}><div className="bg-white rounded-2xl p-4 max-w-2xl w-full max-h-[90vh] overflow-auto" onClick={e=>e.stopPropagation()}><div className="flex justify-between items-center mb-3"><h2 className="font-semibold">Receipt {receipt.name}</h2><button onClick={()=>setReceipt(null)} className="border rounded-lg px-3 py-2">Close</button></div><img src={receipt.url} alt="Submitted payment receipt" className="max-h-[72vh] max-w-full object-contain mx-auto"/></div></div>}
  </div>;
}

import { useRef } from "react";
import { useContentFade } from "../../utils/useContentFade";
import PersonAvatar from "../../components/common/PersonAvatar";
import { useEffect, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { paymentsApi } from "../../services/api";
import { StatusBadge } from "../../components/common/StatusBadge";

export default function AdminPayments() {
  const { toast } = useToast();
  const [payments, setPayments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("needs_review");
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const paymentDialogRef = useRef(null);

  useEffect(() => {
    if (selected?.id && paymentDialogRef.current &&
        !paymentDialogRef.current.open) {
      paymentDialogRef.current.showModal();
    }
  }, [selected?.id]);
  const [loading, setLoading] = useState(false);
  const [proofImage, setProofImage] = useState(null);
  const [proofError, setProofError] = useState('');
  const [proofLoading, setProofLoading] = useState(false);

  useEffect(() => {
    if (!selected?.id) {
      setProofImage(null);
      setProofError('');
      setProofLoading(false);
      return;
    }
    let active = true;
    let objectUrl = null;
    setProofLoading(true);
    setProofImage(null);
    setProofError('');
    paymentsApi.getProof(selected.id).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setProofImage(objectUrl);
    }).catch((err) => {
      if (active) setProofError(err.message || 'Unable to load receipt.');
    }).finally(() => { if (active) setProofLoading(false); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected?.id]);

  const load = async () => {
    try {
      const all = await paymentsApi.getAll();
      setPayments(
        all.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      );
    } catch (e) {
      toast(e.message || "Failed to load payments.", "error");
    }
  };

  useEffect(() => { load(); }, []);

  const listFade = useContentFade(filter, 320);
  const detailFade = useContentFade(selected?.id, 350);
  const needsReview = (p) =>
    ["payment_submitted", "under_verification"].includes(p.status);

  const matchesFilter = (p, value) =>
    value === "all" ||
    (value === "needs_review" ? needsReview(p) : p.status === value);

  const search = query.trim().toLowerCase();

  const filtered = payments
    .filter((p) =>
      matchesFilter(p, filter) &&
      (!dateFilter ||
        String(p.payment_date || "").slice(0, 10) === dateFilter) &&
      (!search ||
        [
          p.appointment?.tracking_number,
          p.client?.name,
          p.client?.email,
          p.reference_number
        ].some((value) =>
          String(value || "").toLowerCase().includes(search)
        ))
    )
    .sort((a, b) => {
      const first = new Date(a.created_at || a.payment_date || 0);
      const second = new Date(b.created_at || b.payment_date || 0);

      return ["needs_review", "payment_submitted", "under_verification"]
        .includes(filter)
        ? first - second
        : second - first;
    });

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const updatePaymentStatus = async (payment, newStatus) => {
    if(loading)return;
    setLoading(true);
    try {
      await paymentsApi.update(payment.id, { status: newStatus });
      if (newStatus === "verified") {
        toast("Payment verified successfully.", "success");
      } else if (newStatus === "rejected") {
        toast("Payment rejected.", "warning");
      } else {
        toast("Payment marked as under verification.", "success");
      }
      await load();
      setSelected(null);
    } catch (e) {
      // The write may have committed even if the network response was lost. Read, never auto-retry.
      if(!e.status || e.status>=500 || e.status===409){
        try{
          const rows=await paymentsApi.getAll({appointment_id:payment.appointment_id});
          const current=rows.find(p=>p.id===payment.id);
          if(current?.status===newStatus){
            toast("Payment status confirmed. No duplicate update was submitted.","success");
            await load();setSelected(null);return;
          }
          if(current){await load();setSelected(current);}
        }catch{ /* keep original error and advise refreshing */ }
      }
      toast(e.message || "Unable to confirm the update. Refresh before trying again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const filterOptions = [
    { value: "needs_review", label: "Needs Review" },
    { value: "payment_submitted", label: "Submitted" },
    { value: "under_verification", label: "Under Review" },
    { value: "verified", label: "Verified" },
    { value: "rejected", label: "Rejected" },
    { value: "all", label: "All" },
  ];

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="font-display text-2xl font-semibold text-gray-900">
          Payment Management
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          Review and verify client payment submissions.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {filterOptions.map((f) => (
          <button
            key={f.value}
            onClick={() => { setFilter(f.value); setPage(1); }}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
              filter === f.value
                ? "bg-gray-900 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:text-gray-900"
            }`}
          >
            {f.label} ({payments.filter(p => matchesFilter(p, f.value)).length})
          </button>
        ))}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            aria-label="Search payments"
            placeholder="Search client, tracking number or reference"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="flex-1 min-w-0 bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />

          <input
            type="date"
            aria-label="Payment date"
            value={dateFilter}
            onChange={e => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />

          {(query || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDateFilter("");
                setPage(1);
              }}
              className="border border-gray-200 rounded-xl px-4 py-2 text-sm"
            >
              Clear Filters
            </button>
          )}
        </div>

        <div ref={listFade} className="min-w-0">
          <div className="space-y-3 lg:hidden">
            {visible.map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p)}
                className="w-full text-left bg-white border border-gray-200 rounded-2xl p-4 space-y-3"
              >
                <div className="flex justify-between items-start gap-3">
                  <span className="font-mono text-xs text-gray-500">
                    {p.appointment?.tracking_number || "-"}
                  </span>

                  <span className="text-lg font-semibold text-gray-900">
                    {"\u20B1"}{Number(p.amount || 0).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <PersonAvatar
                    id={p.client?.id || p.client_id}
                    name={p.client?.name}
                  />

                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 break-all">
                      {p.client?.name || p.client?.email || "-"}
                    </p>

                    <p className="text-xs text-gray-500">
                      {p.payment_date}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-gray-500 break-all">
                  Reference: {p.reference_number || "-"}
                </p>

                <div className="flex justify-between items-center gap-2 border-t border-gray-200 pt-3">
                  <StatusBadge status={p.status}/>

                  <span className="text-xs font-medium text-gray-700">
                    {needsReview(p) ? "Review Payment" : "View Details"}
                  </span>
                </div>
              </button>
            ))}

            {!visible.length && (
              <div className="py-10 text-center text-gray-500">
                No payments found.
              </div>
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto bg-white border border-gray-200 rounded-2xl p-4">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="border-b border-gray-200">
                {["Tracking #", "Client", "Type", "Amount", "Reference", "Date", "Status", "Action"].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left text-gray-500 text-xs uppercase tracking-wider pb-3 pr-4 font-medium"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const isSelected = selected?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={`border-b border-gray-100 cursor-pointer transition-colors ${
                      isSelected ? "bg-gray-50" : "hover:bg-gray-50"
                    }`}
                  >
                    <td className="py-3 pr-4 font-mono text-gray-700 text-xs font-semibold">
                      {p.appointment?.tracking_number || "—"}
                    </td>
                    <td className="py-3 pr-4 text-gray-900 text-xs">
                      <span className="flex items-center gap-2"><PersonAvatar id={p.client?.id || p.client_id} name={p.client?.name}/>{p.client?.name || "—"}</span>
                    </td>
                    <td className="py-3 pr-4 text-gray-500 text-xs capitalize">
                      {(p.type || "").replace("_", " ")}
                    </td>
                    <td className="py-3 pr-4 text-gray-900 font-mono text-xs font-semibold">
                      ₱{(p.amount || 0).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 text-gray-500 font-mono text-xs">
                      {p.reference_number}
                    </td>
                    <td className="py-3 pr-4 text-gray-500 text-xs">
                      {p.payment_date}
                    </td>
                    <td className="py-3">
                      <StatusBadge status={p.status} />
                    </td>

                    <td className="py-3 pl-3">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setSelected(p);
                        }}
                        className="text-xs font-medium text-gray-700 underline whitespace-nowrap"
                      >
                        {needsReview(p) ? "Review" : "View"}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-gray-400">
                    No payments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 text-sm text-gray-500">
          <span>
            {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}
            {" - "}
            {Math.min(currentPage * pageSize, filtered.length)}
            {" of "}{filtered.length} payments
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              className="border border-gray-200 rounded-lg px-3 py-2 disabled:opacity-40"
            >
              Previous
            </button>

            <span>{currentPage} / {pageCount}</span>

            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
              className="border border-gray-200 rounded-lg px-3 py-2 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        {selected && (
          <dialog
            ref={paymentDialogRef}
            aria-labelledby="payment-details-title"
            onCancel={e => {
              e.preventDefault();
              if (!loading) setSelected(null);
            }}
            className="fixed inset-0 m-auto w-full max-w-none max-h-none sm:max-w-xl xl:mr-4 bg-white text-gray-900 p-0 border-0 sm:border sm:border-gray-200 sm:rounded-2xl backdrop:bg-black/70 overflow-hidden"
          >
            <div ref={detailFade} className="flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90dvh]">
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-4">
                <h3 id="payment-details-title" className="font-semibold text-gray-900 text-base">
                  Payment Details
                </h3>
                <button
                  type="button" aria-label="Close payment details" disabled={loading} onClick={() => setSelected(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 text-sm p-4">
                {[
                  ["Tracking #", selected.appointment?.tracking_number || "—"],
                  ["Client", selected.client?.name || "—"],
                  ["Email", selected.client?.email || "—"],
                  ["Amount", `₱${(selected.amount || 0).toLocaleString()}`],
                  ["Reference", selected.reference_number || "—"],
                  ["Payment Date", selected.payment_date || "—"],
                  ["Type", (selected.type || "").replace("_", " ")],
                ].map(([l, v]) => (
                  <div key={l} className="flex justify-between gap-2">
                    <span className="text-gray-500 shrink-0">{l}</span>
                    <span className="text-gray-900 font-medium text-right break-all">
                      {v}
                    </span>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <StatusBadge status={selected.status} />
                </div>

                {/* Appointment balance */}
                {selected.appointment && (
                  <div className="border-t border-gray-200 pt-3 space-y-2">
                    <p className="text-gray-500 uppercase tracking-wider">
                      Appointment Balance
                    </p>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Package</span>
                      <span className="text-gray-900 font-medium">
                        {selected.appointment.package?.name || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Total</span>
                      <span className="text-gray-900 font-mono">
                        ₱{(selected.appointment.total_price || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Paid</span>
                      <span className="text-emerald-600 font-mono">
                        ₱{(selected.appointment.amount_paid || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Balance</span>
                      <span className="text-amber-600 font-mono">
                        ₱{(selected.appointment.remaining_balance || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                {/* Notes */}
                {selected.notes && (
                  <div className="border-t border-gray-200 pt-3">
                    <p className="text-gray-500 uppercase tracking-wider mb-1">
                      Notes
                    </p>
                    <p className="text-gray-700">{selected.notes}</p>
                  </div>
                )}

                {/* Payment proof image */}
                <div className="border-t border-gray-200 pt-3">
                  <p className="text-gray-500 uppercase tracking-wider mb-2">
                    Payment Proof
                  </p>
                  {proofLoading && <p className="text-gray-400">Loading receipt…</p>}
                  {proofImage && (
                    <a
                      href={proofImage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <img
                        src={proofImage}
                        alt="Payment proof"
                        className="w-full rounded-xl max-h-72 object-contain bg-gray-100"
                      />
                      <span className="block text-center text-xs text-gray-500 mt-2">
                        Tap to enlarge payment proof
                      </span>
                    </a>
                  )}
                  {!proofLoading && proofError && <p className="text-red-500">{proofError}</p>}
                  {selected.proof_filename && (
                    <p className="text-gray-400 text-xs mt-1">{selected.proof_filename}</p>
                  )}
                </div>

                </div>

              {["payment_submitted", "under_verification", "rejected"]
                .includes(selected.status) && (
                <div
                  className="shrink-0 bg-white border-t border-gray-200 p-4 space-y-2"
                  style={{
                    paddingBottom: "max(1rem, env(safe-area-inset-bottom))"
                  }}
                >
                  {selected.status === "payment_submitted" && (
                    <button
                      onClick={() =>
                        updatePaymentStatus(selected, "under_verification")
                      }
                      disabled={loading}
                      className="w-full bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 py-2 rounded-xl text-xs transition-colors"
                    >
                      Mark Under Verification
                    </button>
                  )}

                  {["payment_submitted", "under_verification"].includes(
                    selected.status
                  ) && (
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          window.confirm("Verify this payment? Please confirm the receipt and amount first.") && updatePaymentStatus(selected, "verified")
                        }
                        disabled={loading}
                        className="flex-1 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 py-2 rounded-xl text-xs transition-colors"
                      >
                        ✓ Verify
                      </button>
                      <button
                        onClick={() =>
                          window.confirm("Are you sure you want to reject this payment?") && updatePaymentStatus(selected, "rejected")
                        }
                        disabled={loading}
                        className="flex-1 bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 py-2 rounded-xl text-xs transition-colors"
                      >
                        ✕ Reject
                      </button>
                    </div>
                  )}

                  {selected.status === "rejected" && (
                    <button
                      onClick={() =>
                        updatePaymentStatus(selected, "under_verification")
                      }
                      disabled={loading}
                      className="w-full bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 py-2 rounded-xl text-xs transition-colors"
                    >
                      Re-open for Review
                    </button>
                  )}
                </div>
              )}
            </div>
          </dialog>
        )}
      </div>
    </div>
  );
}

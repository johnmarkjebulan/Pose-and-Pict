import PaymentDeadline from '../../components/common/PaymentDeadline';
import {numberValue} from "../../utils/smartInputs.mjs";
import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { useContentFade } from "../../utils/useContentFade";
import PackagePager, { usePackagePage } from "../../components/common/PackagePager";
import { packagePhoto } from "../../utils/catalogMedia";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { QRCodeSVG } from "qrcode.react";
import BookingConfirmation, { canShowConfirmation } from "../../components/common/BookingConfirmation";
import { packagesApi, appointmentsApi, settingsApi, paymentsApi, availabilityApi } from "../../services/api";
import { studioToday } from "../../utils/date";
import StudioPaymentQR from "../../components/common/StudioPaymentQR";

const STEP_LABELS = ["Package", "Schedule", "Details", "Review & Pay"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ── Step Indicator ─────────────────────────────────────────────────────────

function StepIndicator({ current, completed }) {
  return <ol aria-label="Booking steps" className="grid grid-cols-4 gap-2 mb-6 border-b border-gray-200 pb-4">
    {STEP_LABELS.map((label, i) => {
      const done = completed || i < current;
      const active = i === current && !completed;
      return <li key={label} aria-current={active ? "step" : undefined} className="flex flex-col items-center text-center gap-2 min-w-0">
        <span className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold ${active ? "bg-gray-900 text-white" : done ? "pp-book-step-done" : "bg-gray-100 text-gray-500"}`}>{done ? <><span aria-hidden="true">✓</span><span className="sr-only">Completed</span></> : i + 1}</span>
        <span className={`text-[10px] sm:text-xs font-medium ${active || done ? "text-gray-900" : "text-gray-400"}`}>{label}</span>
      </li>;
    })}
  </ol>;
}

// ── Package Step ───────────────────────────────────────────────────────────

function PackageStep({ selected, onSelect }) {
  const { toast } = useToast();
  const [packages, setPackages] = useState([]);
  const pagination = usePackagePage(packages, selected?.id);
  const [loading, setLoading] = useState(true);
  const gridFade = useContentFade(`${pagination.page}:${loading}`, 320);

  useEffect(() => {
    packagesApi.getAll()
      .then(setPackages)
      .catch((err) => {
        setPackages([]);
        toast(err.message || "Could not load packages.", "error");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-gray-400 text-sm">Loading packages…</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="mb-2">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Choose a Package</h2>
        <p className="text-gray-500 text-sm">Select the photography package that best fits your needs.</p>
      </div>
      <div ref={gridFade} className="pp-book-package-grid">
      {pagination.visible.map((pkg) => (
        <button
          key={pkg.id}
          onClick={() => onSelect(pkg)}
          aria-pressed={selected?.id === pkg.id}
          className={`pp-book-package w-full text-left rounded-2xl border-2 overflow-hidden transition-all ${selected?.id === pkg.id ? "border-gray-900 bg-gray-50" : "border-gray-200 bg-white hover:border-gray-300"}`}
        >
          <div className="flex flex-col h-full">
            {packagePhoto(pkg) && <div className="bg-gray-100"><img src={packagePhoto(pkg)} alt={pkg.name} className="pp-book-package-img" /></div>}
            <div className="p-4 flex-1">
          <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
            <div>
              <h3 className="font-semibold text-gray-900">{pkg.name}</h3>
              <p className="text-gray-500 text-sm mt-0.5">{pkg.description}</p>
            </div>
            <div className="shrink-0">
              <div className="text-lg font-bold text-gray-900">₱{pkg.price.toLocaleString()}</div>
              <div className="text-xs text-gray-400">{pkg.duration} min session</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mb-3">
            <span>Up to {pkg.max_people} {Number(pkg.max_people) === 1 ? "person" : "people"}</span>
            {pkg.printed_photos > 0 && <span>{pkg.printed_photos} {Number(pkg.printed_photos) === 1 ? "print" : "prints"}</span>}
          </div>
          {Array.isArray(pkg.services) && pkg.services.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pkg.services.map((s) => (
                <span key={s} className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-lg">{s}</span>
              ))}
            </div>
          )}
          {selected?.id !== pkg.id && <span className="mt-3 inline-block text-sm font-semibold text-gray-900">Select Package</span>}
          {selected?.id === pkg.id && (
            <div className="mt-3 flex items-center gap-1.5 text-emerald-600 text-sm font-medium">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Selected
            </div>
          )}
            </div>
          </div>
        </button>
      ))}
      </div>
      <PackagePager pagination={pagination} />
      {!packages.length && <p className="text-sm text-gray-500">No packages are currently available.</p>}
    </div>
  );
}

// ── Schedule Step ─────────────────────────────────────────────────────────

function ScheduleStep({ selectedDate, selectedTime, onSelectDate, onSelectTime, packageId }) {
  const now = new Date();
  const todayKey = studioToday();
  const [currentMonth, setCurrentMonth] = useState(() => selectedDate ? new Date(selectedDate + "T12:00:00") : new Date(now.getFullYear(), now.getMonth(), 1));
  const [monthDays, setMonthDays] = useState({});
  const [selectedAvailability, setSelectedAvailability] = useState(null);
  const [loadingCal, setLoadingCal] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [refreshVersion,setRefreshVersion]=useState(0);
  const selectedTimeRef=useRef(selectedTime);selectedTimeRef.current=selectedTime;

  const year = currentMonth.getFullYear();
  const monthIndex = currentMonth.getMonth();
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const getDateStr = (day) => `${monthKey}-${String(day).padStart(2, "0")}`;

  useEffect(() => {
    let active = true;
    setLoadingCal(true);
    availabilityApi.getMonth(monthKey, packageId)
      .then((result) => {
        if (!active) return;
        setMonthDays(Object.fromEntries((result.days || []).map((day) => [day.date, day])));
      })
      .catch(() => { if (active) setMonthDays({}); })
      .finally(() => { if (active) setLoadingCal(false); });
    return () => { active = false; };
  }, [monthKey, packageId, refreshVersion]);

  useEffect(() => {
    if (!selectedDate) {
      setSelectedAvailability(null);
      return;
    }
    let active = true;
    setLoadingSlots(true);
    availabilityApi.getDate(selectedDate, null, packageId)
      .then((result) => {
        if (!active) return;
        setSelectedAvailability(result);
        if (selectedTimeRef.current && !result.slots?.some(slot => slot.time === selectedTimeRef.current && slot.available)) onSelectTime("");
      })
      .catch(() => { if (active) setSelectedAvailability(null); })
      .finally(() => { if (active) setLoadingSlots(false); });
    return () => { active = false; };
  }, [selectedDate, packageId, refreshVersion]);

  const isCurrentOrPastMonth = monthKey <= todayKey.slice(0, 7);
  const prevMonth = () => {
    if (isCurrentOrPastMonth) return;
    setCurrentMonth(new Date(year, monthIndex - 1, 1));
  };
  const nextMonth = () => setCurrentMonth(new Date(year, monthIndex + 1, 1));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Select Date & Time</h2>
        <p className="text-gray-500 text-sm">Choose an available date and time for your studio session.</p>
        <button type="button" disabled={loadingCal||loadingSlots} onClick={()=>setRefreshVersion(v=>v+1)} className="mt-2 border rounded-lg px-3 py-2 text-xs cursor-pointer disabled:opacity-50">{loadingCal||loadingSlots?"Refreshing…":"Refresh availability"}</button>
      </div>

      <div className="pp-book-schedule-grid">
      <div className="bg-white border border-gray-200 rounded-2xl p-3 sm:p-5 min-w-0">
        <div className="flex items-center justify-between mb-5">
          <button type="button" onClick={prevMonth} disabled={isCurrentOrPastMonth} aria-label="Previous month"
            className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
            <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span className="font-semibold text-gray-900 text-sm">{MONTH_NAMES[monthIndex]} {year}</span>
          <button type="button" onClick={nextMonth} aria-label="Next month"
            className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors">
            <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>

        <div className="grid grid-cols-7 mb-1">
          {DAY_LABELS.map((d) => <div key={d} className="text-center text-[10px] sm:text-xs text-gray-400 font-medium py-1">{d}</div>)}
        </div>

        {loadingCal ? (
          <div className="text-center text-gray-400 text-sm py-8">Loading availability…</div>
        ) : (
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {Array.from({ length: firstDayOfWeek }).map((_, i) => <div key={`e-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const dateStr = getDateStr(day);
              const info = monthDays[dateStr];
              const status = info?.status || "closed";
              const disabled = dateStr < todayKey || status === "closed" || status === "full" || status === "unavailable";
              const isSel = selectedDate === dateStr;
              const statusClass = status === "full"
                ? "bg-red-50 text-red-300"
                : status === "limited"
                  ? "bg-yellow-50 text-gray-800 hover:bg-yellow-100"
                  : status === "available"
                    ? "text-gray-800 hover:bg-gray-100"
                    : "text-gray-300";
              const dotColor = status === "full" ? "bg-red-400" : status === "limited" ? "bg-yellow-400" : status === "available" ? "bg-emerald-400" : "";
              return (
                <button type="button" key={day} disabled={disabled}
                  onClick={() => { onSelectDate(dateStr); onSelectTime(""); }}
                  className={`min-h-[46px] sm:min-h-[52px] rounded-lg sm:rounded-xl flex flex-col items-center justify-center text-xs transition-all ${isSel ? "bg-gray-900 text-white font-semibold" : `${statusClass} ${disabled ? "cursor-not-allowed" : "cursor-pointer font-medium"}`}`}>
                  <span>{day}</span>
                  {!isSel && dotColor && <span className={`w-1.5 h-1.5 rounded-full mt-1 ${dotColor}`} />}
                  {!isSel && (status === "closed" || status === "unavailable") && dateStr >= todayKey && <span className="hidden sm:block text-[9px] mt-0.5">{info?.reason === "Past time" ? "Past" : status === "unavailable" ? "Unavailable" : "Closed"}</span>}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex gap-x-4 gap-y-2 mt-4 pt-4 border-t border-gray-100 flex-wrap">
          {[{ color: "bg-emerald-400", label: "Available" }, { color: "bg-yellow-400", label: "Limited" }, { color: "bg-red-400", label: "Full" }].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1.5 text-xs text-gray-500"><span className={`w-2 h-2 rounded-full ${color}`} />{label}</div>
          ))}
          <div className="flex items-center gap-1.5 text-xs text-gray-400"><span className="w-2 h-2 rounded-full bg-gray-200" />Closed / Past / Unavailable</div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 min-w-0">
      {selectedDate ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-gray-900">
              Times for {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" })}
            </h3>
            {selectedAvailability && !loadingSlots && <div className="text-xs text-gray-500 space-y-1"><p>{selectedAvailability.slots.filter(slot => slot.available).length} available time slot(s)</p>{selectedAvailability.daily_limit_enabled !== false && <p>Daily capacity remaining: {selectedAvailability.daily_remaining}</p>}</div>}
          </div>
          {loadingSlots ? (
            <div className="text-sm text-gray-400 py-5">Loading time slots…</div>
          ) : !selectedAvailability || selectedAvailability.slots.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">No studio time slots are available for this date.</div>
          ) : (
            <div className="pp-book-time-grid">
              {selectedAvailability.slots.map((slot) => {
                const isSel = selectedTime === slot.time;
                return (
                  <button type="button" key={slot.time} disabled={!slot.available} onClick={() => onSelectTime(slot.time)}
                    className={`min-h-[52px] px-3 py-2 rounded-xl border-2 text-sm text-center transition-all font-semibold ${isSel ? "border-gray-900 bg-gray-900 text-white" : slot.available ? "border-gray-200 bg-white hover:border-gray-400 text-gray-800" : "border-gray-100 bg-gray-50 text-gray-300 cursor-not-allowed"}`}>
                    <span className="block">{formatTime12(slot.time)}</span>
                    <span className={`block text-[10px] mt-0.5 ${isSel ? "text-white/70" : slot.available ? "text-gray-400" : "text-gray-300"}`}>
                      {slot.blocked ? "Blocked" : slot.available ? "Available" : (slot.reason || "Full")}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : <div className="py-6 text-center"><h3 className="text-sm font-semibold text-gray-900">Available times</h3><p className="text-sm text-gray-500 mt-2">Choose a date on the calendar to see available sessions.</p></div>}
      </div>
      </div>
    </div>
  );
}

// ── Details Step ───────────────────────────────────────────────────────────

function DetailsStep({ pkg, numPeople, setNumPeople, specialRequests, setSpecialRequests, errors }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Session Details</h2>
        <p className="text-gray-500 text-sm">Tell us more about your group and any special requests.</p>
      </div>
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm">
        <div className="font-medium text-gray-900 mb-1">{pkg.name}</div>
        <div className="text-gray-500">Up to {pkg.max_people} {Number(pkg.max_people) === 1 ? "person" : "people"} · {pkg.duration} min</div>
      </div>
      <div>
        <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Number of People</label>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setNumPeople(Math.max(1, Math.min(Number(pkg.max_people), (Number(numPeople)||1) - 1)))}
            className="w-10 h-10 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-lg transition-colors"
          >
            −
          </button>
          <input aria-label="Number of people" type="number" inputMode="numeric" min="1" max={pkg.max_people} step="1" value={numPeople} onChange={e=>setNumPeople(e.target.value)} className="w-20 border rounded-lg px-2 py-2 text-center text-gray-900 font-semibold text-lg bg-white"/>
          <button
            onClick={() => setNumPeople(Math.max(1, Math.min(Number(pkg.max_people), (Number(numPeople)||0) + 1)))}
            className="w-10 h-10 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-lg transition-colors"
          >
            +
          </button>
          <span className="text-gray-400 text-sm">/ {pkg.max_people} max</span>
        </div>
        {errors.numPeople && <p className="text-red-500 text-xs mt-1">{errors.numPeople}</p>}
      </div>
      <div>
        <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
          Special Requests <span className="normal-case">(optional)</span>
        </label>
        <textarea
          value={specialRequests}
          onChange={(e) => setSpecialRequests(e.target.value)}
          placeholder="Backdrop preference, props, styling notes, accessibility needs..."
          rows={4}
          className="w-full bg-gray-50 border border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400 px-4 py-3 rounded-xl outline-none text-sm transition-colors resize-none"
        />
      </div>
    </div>
  );
}

// ── Addon Step ─────────────────────────────────────────────────────────────

function AddonStep({ selected, onToggle }) {
  const { toast } = useToast();
  const [addons, setAddons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    packagesApi.getAddons()
      .then(setAddons)
      .catch((err) => {
        setAddons([]);
        toast(err.message || "Could not load add-ons.", "error");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-gray-400 text-sm">Loading add-ons…</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="mb-2">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Add-ons</h2>
        <p className="text-gray-500 text-sm">Enhance your session with optional extras.</p>
      </div>
      {addons.length === 0 ? (
        <div className="text-gray-400 text-sm bg-gray-50 border border-gray-200 rounded-xl px-4 py-5 text-center">
          No add-ons available at this time.
        </div>
      ) : (
        addons.map((addon) => {
          const isSelected = selected.includes(addon.id);
          return (
            <button
              key={addon.id}
              onClick={() => onToggle(addon.id, addon)}
              className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between
                ${isSelected ? "border-gray-900 bg-gray-50" : "border-gray-200 bg-white hover:border-gray-300"}`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-all ${isSelected ? "border-gray-900 bg-gray-900" : "border-gray-300"}`}
                >
                  {isSelected && (
                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
                <div>
                  <div className="font-medium text-gray-900 text-sm">{addon.name}</div>
                  <div className="text-gray-500 text-xs mt-0.5">{addon.description}</div>
                </div>
              </div>
              <div className="text-gray-900 font-semibold text-sm ml-4 shrink-0">+₱{addon.price.toLocaleString()}</div>
            </button>
          );
        })
      )}
    </div>
  );
}

// ── Summary Step ───────────────────────────────────────────────────────────

function SummaryRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="text-gray-900 text-right">{value}</span>
    </div>
  );
}

function SummaryStep({ pkg, selectedDate, selectedTime, numPeople, specialRequests, selectedAddonIds, addonObjects, total }) {
  const dateDisplay = new Date(selectedDate + "T12:00:00").toLocaleDateString("en-PH", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });


  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Booking Summary</h2>
        <p className="text-gray-500 text-sm">Review your details before confirming.</p>
      </div>

      <div className="pp-book-summary-grid">
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5">
          <div className="text-gray-900 font-semibold">{pkg.name}</div>
          <div className="text-gray-500 text-sm">{dateDisplay} · {formatTime12(selectedTime)}</div>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 text-sm">
          <SummaryRow label="Date" value={dateDisplay} />
          <SummaryRow label="Time" value={formatTime12(selectedTime)} />
          <SummaryRow label="People" value={`${numPeople} person${numPeople !== 1 ? "s" : ""}`} />
          {specialRequests && <SummaryRow label="Special Requests" value={specialRequests} />}
        </div>

      </div>
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 flex flex-col gap-2 text-sm">
          <h3 className="text-gray-900 font-semibold mb-2">Payment summary</h3>
          <SummaryRow label="Package Price" value={`₱${pkg.price.toLocaleString()}`} />
          {addonObjects.map((a) => (
            <SummaryRow key={a.id} label={a.name} value={`+₱${a.price.toLocaleString()}`} />
          ))}
          <div className="border-t border-gray-100 pt-2 mt-1 flex justify-between font-semibold text-gray-900">
            <span>Total</span>
            <span>₱{total.toLocaleString()}</span>
          </div>
        </div>

        <div className="border-t border-gray-200 px-5 py-4 bg-amber-50"><p className="text-sm font-semibold">Full Payment Due: ₱{total.toLocaleString()}</p><p className="text-xs mt-2">Confirm the booking below, then submit payment proof within 30 minutes to keep your reservation.</p></div>
      </div>
      </div>
    </div>
  );
}

// ── Payment Step ───────────────────────────────────────────────────────────

export function PaymentStep({ appt, settings, onComplete }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    amount: String(appt.remaining_balance || ""),
    reference: "",
    payment_date: studioToday(),
    proof: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    const amt = parseFloat(form.amount);
    if (!form.amount || isNaN(amt) || amt <= 0) e.amount = "Enter a valid amount.";
    else if (Math.round(amt * 100) !== Math.round(appt.remaining_balance * 100)) e.amount = "Full payment is required.";
    if (!form.reference.trim()) e.reference = "Reference number is required.";
    if (!form.payment_date) e.payment_date = "Payment date is required.";
    if (!form.proof) e.proof = "Upload a screenshot of your transaction.";
    else if (form.proof.size > 5 * 1024 * 1024) e.proof = "Payment proof must be 5 MB or smaller.";
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    if (!user) return;
    setSubmitting(true);

    try {
      const amt = parseFloat(form.amount);

      await paymentsApi.create({
        appointment_id: appt.id,
        client_id: user.id,
        amount: amt,
        type: "full",
        reference_number: form.reference,
        payment_date: form.payment_date,
        proof: form.proof,
        status: "payment_submitted",
      });

      toast("Payment submitted! Awaiting admin verification.", "success");
      onComplete();
    } catch (err) {
      toast(err.message || "Failed to submit payment. Try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const paymentNumber = settings?.qr_gcash_number || settings?.qr_paymaya_number || "";
  const studioName = settings?.studio_name || "Pose and Pics Photography Studio";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Pay in Full</h2>
        <PaymentDeadline appointment={appt}/>
        <p className="text-gray-500 text-sm">
          Use the studio's verified payment QR image or official payment details, then upload the transaction screenshot.
        </p>
      </div>

      <div className="pp-book-summary-grid">
        {/* QR Code panel */}
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 flex flex-col items-center gap-4 self-start">
          <div className="text-xs text-gray-500 uppercase tracking-wider font-medium self-start">Official Studio Payment QR</div>
          <StudioPaymentQR size={190} />
          <div className="text-center">
            {paymentNumber && <div className="font-mono text-lg font-bold text-gray-900">{paymentNumber}</div>}
            <div className="text-gray-500 text-sm">{studioName}</div>
            <p className="text-xs text-gray-500 mt-2">Confirm the recipient name inside your e-wallet before paying.</p>
          </div>
          <div className="w-full bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 leading-relaxed">
            <strong>Use your tracking number as reference:</strong>
            <br />
            <span className="tracking-number text-amber-900 font-semibold">{appt.tracking_number}</span>
          </div>
        </div>

        {/* Form */}
        <div className="flex flex-col gap-5">
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm">
            <div className="flex justify-between mb-1.5">
              <span className="text-gray-500">Total Booking</span>
              <span className="font-mono text-gray-900">₱{appt.total_price.toLocaleString()}</span>
            </div>
            <div className="flex justify-between font-semibold pt-1.5 border-t border-gray-200">
              <span className="text-gray-900">Full Payment Due</span>
              <span className="text-gray-900 font-mono">₱{appt.remaining_balance.toLocaleString()}</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Amount Paid (₱)</label>
              <input
                type="number"
                value={form.amount}
                min="1"
                readOnly
                className="w-full bg-gray-50 border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-3 rounded-xl outline-none text-sm transition-colors"
              />
              {errors.amount && <p className="text-red-500 text-xs mt-1">{errors.amount}</p>}
            </div>

            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Transaction / Reference Number</label>
              <input
                type="text"
                value={form.reference}
                placeholder="TXN1234567890"
                onChange={(e) => { setForm((f) => ({ ...f, reference: e.target.value })); setErrors({}); }}
                className="w-full bg-gray-50 border border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400 px-4 py-3 rounded-xl outline-none text-sm transition-colors"
              />
              {errors.reference && <p className="text-red-500 text-xs mt-1">{errors.reference}</p>}
            </div>

            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Payment Date</label>
              <input
                type="date"
                value={form.payment_date}
                max={studioToday()}
                onChange={(e) => { setForm((f) => ({ ...f, payment_date: e.target.value })); setErrors({}); }}
                className="w-full bg-gray-50 border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-3 rounded-xl outline-none text-sm transition-colors"
              />
              {errors.payment_date && <p className="text-red-500 text-xs mt-1">{errors.payment_date}</p>}
            </div>

            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Transaction Screenshot</label>
              <div
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${form.proof ? "border-gray-400 bg-gray-50" : "border-gray-200 hover:border-gray-400 hover:bg-gray-50"}`}
              >
                {form.proof ? (
                  <div>
                    <p className="text-gray-900 text-sm font-medium">{form.proof.name}</p>
                    <p className="text-gray-500 text-xs mt-0.5">{(form.proof.size / 1024).toFixed(0)} KB</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-gray-500 text-sm">Click to upload screenshot</p>
                    <p className="text-gray-400 text-xs mt-0.5">JPG, PNG · Max 5MB</p>
                  </div>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 5 * 1024 * 1024) { toast("File too large. Max 5MB.", "error"); return; }
                    setForm((prev) => ({ ...prev, proof: f }));
                    setErrors((prev) => { const n = { ...prev }; delete n.proof; return n; });
                  }}
                />
              </div>
              {errors.proof && <p className="text-red-500 text-xs mt-1">{errors.proof}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl text-sm transition-colors"
            >
              {submitting ? "Submitting…" : "Submit Payment Proof"}
            </button>
            <p className="text-xs text-gray-500">Submit payment proof within 30 minutes of booking (or a new 30-minute window after rejection). Submitted proof keeps your reservation until review. If payment was sent but the deadline passed, contact the studio. You can resume from My Bookings.</p>
          </form>
        </div>
      </div>
    </div>
  );
}

// ── Confirmation Step ──────────────────────────────────────────────────────

function ConfirmationStep({ appt }) {
  const navigate = useNavigate();
  const dateDisplay = new Date(appt.date + "T12:00:00").toLocaleDateString("en-PH", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
  const qrValue = appt.qr_payload; // Signed QR supplied by the backend; never construct locally.

  return (
    <div className="text-center flex flex-col items-center gap-4 py-3">
      <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
        <svg className="w-8 h-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Booking Submitted!</h2>
        <p className="text-gray-500 text-sm max-w-xl mx-auto">
          Your booking and payment proof have been submitted. Our team will verify your payment
          and confirm your appointment within 24 hours.
        </p>
      </div>

      <div className="pp-book-summary-grid w-full max-w-3xl">
      <div className="bg-white border border-gray-200 rounded-2xl p-4">
        <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">Tracking Number</div>
        <div className="tracking-number text-xl font-bold text-gray-900 mb-4">{appt.tracking_number}</div>
        <div className="text-gray-500 text-sm mb-1">{dateDisplay}</div>
        <div className="text-gray-500 text-sm">{formatTime12(appt.time)}</div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col items-center gap-3">
        <div className="text-gray-500 text-xs uppercase tracking-wider">Booking Check-in</div>
        {!canShowConfirmation(appt) && <p className="text-sm text-amber-700 text-center">Your booking QR is currently unavailable. Please reopen My Bookings.</p>}
        {canShowConfirmation(appt) && qrValue && <div className="pp-qr-paper bg-white border border-gray-100 rounded-xl p-3"><QRCodeSVG value={qrValue} size={140} fgColor="#111827" bgColor="#ffffff" level="M" /></div>}
        <p className="text-gray-400 text-xs text-center leading-relaxed">Keep your booking QR for reference. Full payment verification is required before check-in. Do not use an old screenshot after an account security reset.</p>
      </div>

      </div>
      <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
        <button
          onClick={() => navigate("/client/appointments")}
          className="flex-1 bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 rounded-xl text-sm transition-colors"
        >
          View Appointment
        </button>
        <button
          onClick={() => navigate("/client/dashboard")}
          className="flex-1 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold py-3 rounded-xl text-sm transition-colors"
        >
          Dashboard
        </button>
      </div>
    </div>
  );
}

// ── Main Booking Wizard ────────────────────────────────────────────────────

export default function BookingWizard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [completed, setCompleted] = useState(false);
  const contentRef = useRef(null);
  useEffect(() => { contentRef.current?.scrollIntoView({ block: "start", behavior: "instant" }); }, [step, completed]);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [numPeople, setNumPeople] = useState(1);
  const [specialRequests, setSpecialRequests] = useState("");
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [addonObjects, setAddonObjects] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [createdAppt, setCreatedAppt] = useState(null);
  const stepFade = useContentFade(`${step}:${completed}:${createdAppt?.id ?? ""}`, 350);
  const [submitting, setSubmitting] = useState(false);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    settingsApi.get()
      .then(setSettings)
      .catch((err) => toast(err.message || "Could not load studio payment settings.", "error"));
  }, []);

  const total = selectedPackage
    ? Number(selectedPackage.price) + addonObjects.reduce((s, a) => s + Number(a.price), 0)
    : 0;


  const toggleAddon = (id, addonObj) => {
    if (selectedAddonIds.includes(id)) {
      setSelectedAddonIds(ids => ids.filter(v => v !== id));
      setAddonObjects(objs => objs.filter(a => a.id !== id));
    } else {
      setSelectedAddonIds(ids => [...ids, id]);
      if (addonObj) setAddonObjects(objs => [...objs, addonObj]);
    }
  };

  const canNext = () => {
    if (step === 0) return !!selectedPackage;
    if (step === 1) return !!(selectedDate && selectedTime);
    return true;
  };

  const handleNext = () => {
    if (step === 2) {
      const e = {};
      const count=numberValue(numPeople,{min:1,max:Number(selectedPackage?.max_people||1)});
      if(count===null)e.numPeople="Enter a whole number between 1 and the package guest limit.";
      if (Object.keys(e).length) { setFieldErrors(e); return; }
      setFieldErrors({});
      setNumPeople(count);
    }
    setStep((s) => s + 1);
  };

  const handleCreateAppointment = async () => {
    if (!user || !selectedPackage || !selectedDate || !selectedTime || submitting || createdAppt) return;
    const guestCount=numberValue(numPeople,{min:1,max:Number(selectedPackage.max_people)});
    if(guestCount===null){toast("Enter a valid guest count.","error");return;}
    setSubmitting(true);

    try {
      const appt = await appointmentsApi.create({
        package_id: selectedPackage.id,
        date: selectedDate,
        time: selectedTime,
        num_people: guestCount,
        special_requests: specialRequests,
        addon_ids: selectedAddonIds,
      });

      setCreatedAppt(appt);
      setStep(3);
      contentRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      toast("Booking created! Please submit your full payment.", "info");
    } catch (err) {
      toast(err.message || "Failed to create booking. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const renderStep = () => {
    if (completed && createdAppt) return <ConfirmationStep appt={createdAppt} />;
    if (step === 3 && createdAppt) {
      return (
        <>
          {canShowConfirmation(createdAppt) && (
            <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-4">
              <h3 className="text-center font-semibold mb-3">
                Your Booking QR Code
              </h3>
              <BookingConfirmation appointment={createdAppt} />
            </div>
          )}
          <PaymentStep
            appt={createdAppt}
            settings={settings}
            onComplete={() => setCompleted(true)}
          />
        </>
      );
    }
    if (step === 3 && selectedPackage && selectedDate && selectedTime) {
      return (
        <SummaryStep
          pkg={selectedPackage}
          selectedDate={selectedDate}
          selectedTime={selectedTime}
          numPeople={numPeople}
          specialRequests={specialRequests}
          selectedAddonIds={selectedAddonIds}
          addonObjects={addonObjects}
          total={total}
          settings={settings}
        />
      );
    }
    if (step === 2 && selectedPackage) {
      return (
        <div className="pp-book-summary-grid">
          <DetailsStep pkg={selectedPackage} numPeople={numPeople} setNumPeople={setNumPeople}
            specialRequests={specialRequests} setSpecialRequests={setSpecialRequests} errors={fieldErrors} />
          <div className="pp-book-addons"><AddonStep selected={selectedAddonIds} onToggle={toggleAddon} /></div>
        </div>
      );
    }
    if (step === 1) {
      return (
        <ScheduleStep
          selectedDate={selectedDate}
          selectedTime={selectedTime}
          onSelectDate={setSelectedDate}
          onSelectTime={setSelectedTime}
          packageId={selectedPackage?.id}
        />
      );
    }
    return (
      <PackageStep
        selected={selectedPackage}
        onSelect={(p) => { if (selectedPackage?.id !== p.id) { setSelectedPackage(p); setSelectedDate(""); setSelectedTime(""); setSelectedAddonIds([]); setAddonObjects([]); setNumPeople(n => Math.max(1,Math.min(Number(n)||1,p.max_people))); } }}
      />
    );
  };

  const showNav = !createdAppt && !completed;
  const studioAddress = settings?.studio_address || "";

  return (
    <div ref={contentRef} className="animate-fade-in pp-book-wizard pp-book-scroll-target">
      <div className="mb-5">
        <h1 className="text-2xl font-semibold text-gray-900">New Booking</h1>
        <p className="text-gray-500 text-sm mt-1">
          Book your portrait session{studioAddress ? ` at ${studioAddress}` : ""}.
        </p>
      </div>

      <div className="pp-book-shell bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 card-shadow">
        <StepIndicator current={step} completed={completed} />
        <div ref={stepFade} className="pp-book-step">
          {renderStep()}
        </div>

        {showNav && (
          <div className="pp-book-nav flex flex-row items-center justify-between gap-3 mt-5 py-3 border-t border-gray-100 sticky bottom-0 z-10 bg-white rounded-b-xl">
            <button
              disabled={submitting}
              onClick={() => step === 0 ? navigate("/client/dashboard") : setStep((s) => s - 1)}
              className="min-w-[92px] px-5 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold rounded-xl text-sm transition-colors"
            >
              {step === 0 ? "Cancel" : "Back"}
            </button>

            {step < 3 ? (
              <button
                onClick={handleNext}
                disabled={!canNext()}
                className="min-w-[104px] px-6 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:opacity-40 text-white font-semibold rounded-xl text-sm transition-colors"
              >
                {step === 0 ? "Continue to Schedule" : "Next"}
              </button>
            ) : (
              <button
                onClick={handleCreateAppointment}
                disabled={submitting}
                className="min-w-[104px] px-6 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white font-semibold rounded-xl text-sm transition-colors"
              >
                {submitting ? "Creating…" : "Confirm & Pay"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

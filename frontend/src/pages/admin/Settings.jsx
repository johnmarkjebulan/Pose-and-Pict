import EditableTime from "../../components/common/EditableTime";
import {numberValue,parseTypedTime} from "../../utils/smartInputs.mjs";
import { useContentFade } from "../../utils/useContentFade";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useToast } from "../../contexts/ToastContext";
import { settingsApi } from "../../services/api";
import ActivityLogs from "./ActivityLogs";
import ClientProfile from "../client/Profile";
import StudioPaymentQR from "../../components/common/StudioPaymentQR";

const TABS = [
  { value: "profile", label: "My Profile" },
  { value: "studio", label: "Studio Info" },
  { value: "availability", label: "Hours & Capacity" },
  { value: "booking", label: "Payment Policy" },
  { value: "cancellation", label: "Cancellation" },
  { value: "payment", label: "QR Payment" },
  { value: "activity", label: "Activity Logs" },
];

const DAY_KEYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function InputField({ label, value, onChange, type = "text", disabled = false, hint = "" }) {
  return (
    <div>
      <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
        {label}
      </label>
      <input
        type={type === "number" ? "text" : type}
        inputMode={type === "number" ? "decimal" : undefined}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange && onChange(e.target.value)}
        className={`w-full border px-4 py-3 rounded-xl outline-none text-sm transition-colors ${
          disabled
            ? "bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed"
            : "bg-white border-gray-200 focus:border-gray-400 text-gray-900"
        }`}
      />
      {hint && <p className="text-gray-400 text-xs mt-1">{hint}</p>}
    </div>
  );
}

export default function AdminSettings() {
  const location = useLocation();
  const { toast } = useToast();

  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("tab") === "activity" ? "activity" : "profile");
  const tabFade = useContentFade(tab, 350);
  useEffect(()=>{if(new URLSearchParams(location.search).get("tab")==="activity")setTab("activity");},[location.search]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [qrUploading, setQrUploading] = useState(false);
  const [qrRefresh, setQrRefresh] = useState(0);

  useEffect(() => {
    settingsApi
      .get()
      .then((data) => setSettings(data))
      .catch((err) => { setLoadError(err.message || "Failed to load settings."); toast(err.message || "Failed to load settings.", "error"); })
      .finally(() => setLoading(false));
  }, []);

  const saveSettings = async (partial) => {
    try {
      const payload={...partial};
      const rules={studio_lat:{decimal:'coordinate',min:-90,max:90},studio_lng:{decimal:'coordinate',min:-180,max:180},daily_capacity:{min:1},slot_interval_minutes:{min:5,max:240},grace_period_minutes:{max:60},cancellation_hours:{},reschedule_hours:{}};
      for(const [field,rule] of Object.entries(rules)){if(Object.hasOwn(payload,field)){const n=numberValue(payload[field],rule);if(n===null)throw Error('Enter a valid '+field.replace(/_/g,' ')+'.');payload[field]=n;}}
      if(payload.business_hours){const hours={...payload.business_hours};for(const day of DAY_KEYS){const row=hours[day];if(!row)continue;const open=parseTypedTime(row.open),close=parseTypedTime(row.close);if(!row.closed&&(!open||!close||close<=open))throw Error('Enter valid opening and closing times for '+day+'.');hours[day]={...row,open:open||'09:00',close:close||'17:00'};}payload.business_hours=hours;}
      const updated = await settingsApi.update(payload);
      setSettings(updated);
      toast("Settings saved.", "success");
    } catch (err) {
      toast(err.message || "Failed to save settings.", "error");
    }
  };

  return (
    <div className={`animate-fade-in ${tab === "activity" ? "max-w-6xl" : "max-w-2xl"}`}>
      <div className="mb-8">
        <h1 className="font-display text-2xl font-semibold text-gray-900">Settings</h1>
        <p className="text-gray-500 text-sm mt-1">
          Manage your account and studio configuration.
        </p>
      </div>

      {/* Tab nav */}
      <div className="flex flex-wrap gap-2 mb-6">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.value
                ? "bg-gray-900 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:text-gray-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div ref={tabFade}>
      {tab === "activity" && <ActivityLogs />}
      {tab !== "profile" && tab !== "activity" && loading && <p className="text-gray-400 text-sm py-6">Loading settings…</p>}
      {tab !== "profile" && tab !== "activity" && !loading && !settings && <div role="alert" className="bg-white border border-gray-200 rounded-xl p-5 text-sm"><p>{loadError || "Studio settings unavailable."}</p><button onClick={() => window.location.reload()} className="underline mt-3">Retry</button></div>}
      {tab === "profile" && <ClientProfile embedded />}

      {/* Studio Info */}
      {settings && tab === "studio" && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Studio Information</h2>
          <div className="flex flex-col gap-4">
            <InputField
              label="Studio Name"
              value={settings.studio_name}
              onChange={(v) => setSettings((s) => ({ ...s, studio_name: v }))}
            />
            <InputField
              label="Address"
              value={settings.studio_address}
              onChange={(v) => setSettings((s) => ({ ...s, studio_address: v }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField
                label="Latitude"
                value={String(settings.studio_lat)}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, studio_lat: v }))
                }
                type="number"
              />
              <InputField
                label="Longitude"
                value={String(settings.studio_lng)}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, studio_lng: v }))
                }
                type="number"
              />
            </div>
            <InputField
              label="Phone Number"
              value={settings.studio_phone}
              onChange={(v) => setSettings((s) => ({ ...s, studio_phone: v }))}
              type="tel"
            />
            <InputField
              label="Email"
              value={settings.studio_email}
              onChange={(v) => setSettings((s) => ({ ...s, studio_email: v }))}
              type="email"
            />
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-700 leading-relaxed">
              Studio address and coordinates are shown on the public landing page for clients to
              find the studio.
            </div>
            <button
              onClick={() =>
                saveSettings({
                  studio_name: settings.studio_name,
                  studio_address: settings.studio_address,
                  studio_lat: settings.studio_lat,
                  studio_lng: settings.studio_lng,
                  studio_phone: settings.studio_phone,
                  studio_email: settings.studio_email,
                })
              }
              className="self-start bg-gray-900 hover:bg-gray-800 text-white font-semibold px-8 py-3 rounded-xl text-sm transition-colors"
            >
              Save Studio Info
            </button>
          </div>
        </div>
      )}

      {/* Operating hours and capacity */}
      {settings && tab === "availability" && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-4 sm:p-6">
          <h2 className="font-semibold text-gray-900 mb-1">Default Operating Rules</h2>
          <p className="text-gray-500 text-sm mb-6">These rules generate client booking slots automatically. Admin Schedules only overrides specific dates or times.</p>

          <div className="space-y-3 mb-7">
            {DAY_KEYS.map((day) => {
              const hours = settings.business_hours?.[day] || { open: "09:00", close: "17:00", closed: day === "Sun" };
              const updateHours = (changes) => setSettings((current) => ({
                ...current,
                business_hours: {
                  ...(current.business_hours || {}),
                  [day]: { ...hours, ...changes },
                },
              }));
              return (
                <div key={day} className="grid grid-cols-1 sm:grid-cols-[70px_1fr_1fr_auto] gap-2 sm:gap-3 items-center rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="font-semibold text-sm text-gray-800">{day}</div>
                  <label className="text-xs text-gray-500">
                    <span className="block mb-1">Open</span>
                    <EditableTime label={day+' open time'} value={hours.open ?? "09:00"} disabled={hours.closed}
                      onChange={(v) => updateHours({ open: v })}
                      className="w-full bg-white border border-gray-200 px-3 py-2 rounded-lg text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                  </label>
                  <label className="text-xs text-gray-500">
                    <span className="block mb-1">Close</span>
                    <EditableTime label={day+' close time'} value={hours.close ?? "17:00"} disabled={hours.closed}
                      onChange={(v) => updateHours({ close: v })}
                      className="w-full bg-white border border-gray-200 px-3 py-2 rounded-lg text-sm disabled:bg-gray-100 disabled:text-gray-400" />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-gray-600 sm:pt-5">
                    <input type="checkbox" checked={Boolean(hours.closed)} onChange={(e) => updateHours({ closed: e.target.checked })} className="w-4 h-4 accent-gray-900" />
                    Closed
                  </label>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <div className="space-y-2"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={settings.business_hours?._daily_limit_enabled !== false} onChange={e=>setSettings(s=>({...s,business_hours:{...s.business_hours,_daily_limit_enabled:e.target.checked}}))}/>Enable Daily Booking Limit</label>
            <InputField label="Daily Capacity" type="number" value={settings.daily_capacity} disabled={settings.business_hours?._daily_limit_enabled === false}
              onChange={(v) => setSettings((s) => ({ ...s, daily_capacity: v }))}
              hint={settings.business_hours?._daily_limit_enabled === false ? "No fixed limit. Available time and duration rules still apply." : "Maximum counted bookings for one date, including completed sessions."} /></div>
            <InputField label="Slot Capacity" type="number" value={1} disabled
              hint="One photography reservation per start time." />
            <InputField label="Slot Interval (minutes)" type="number" value={settings.slot_interval_minutes ?? 60}
              onChange={(v) => setSettings((s) => ({ ...s, slot_interval_minutes: v }))}
              hint="5-240 minutes between generated start times. Recommended: 5." />
          </div>

          <div className="mb-5">
            <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">Preparation Buffer</label>
            <select className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm bg-white" value={settings.business_hours?._preparation_buffer_minutes ?? 5}
              onChange={e => setSettings(s => ({ ...s, business_hours: { ...s.business_hours, _preparation_buffer_minutes: Number(e.target.value) } }))}>
              {[0,5,10,15].map(n => <option key={n} value={n}>{n} minutes</option>)}
            </select>
            <p className="text-gray-400 text-xs mt-1">Extra time between reservations, not deducted from photography. Existing reservations keep their booked time.</p>
          </div>
          <button onClick={() => saveSettings({
            business_hours: settings.business_hours,
            preparation_buffer_minutes: settings.business_hours?._preparation_buffer_minutes ?? 5,
            daily_limit_enabled: settings.business_hours?._daily_limit_enabled !== false,
            ...(settings.business_hours?._daily_limit_enabled !== false ? {daily_capacity:settings.daily_capacity} : {}),
            slot_capacity: 1,
            slot_interval_minutes: settings.slot_interval_minutes ?? 60,
          })}
            className="bg-gray-900 hover:bg-gray-800 text-white font-semibold px-6 py-3 rounded-xl text-sm transition-colors">
            Save Operating Rules
          </button>
        </div>
      )}

      {/* Booking Policy */}
      {settings && tab === "booking" && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-6">
          <h2 className="font-semibold text-gray-900 mb-5">Payment & Check-in Policy</h2>
          <div className="flex flex-col gap-5">
            <p className="text-sm text-gray-500">Full payment is required in one transaction before the session. The admin verifies the payment proof.</p>
            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                Check-in Grace Period (minutes)
              </label>
              <input
                type="number"
                value={settings.grace_period_minutes}
                min="0"
                max="60"
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    grace_period_minutes: e.target.value,
                  }))
                }
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-3 rounded-xl outline-none text-sm"
              />
              <p className="text-gray-400 text-xs mt-1">
                Clients arriving within this window after their scheduled time are not marked
                no-show.
              </p>
            </div>

            <button
              onClick={() =>
                saveSettings({
                  grace_period_minutes: settings.grace_period_minutes,
                })
              }
              className="self-start bg-gray-900 hover:bg-gray-800 text-white font-semibold px-8 py-3 rounded-xl text-sm transition-colors"
            >
              Save Booking Policy
            </button>
          </div>
        </div>
      )}

      {/* Cancellation Policy */}
      {settings && tab === "cancellation" && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-6">
          <h2 className="font-semibold text-gray-900 mb-5">
            Cancellation & Reschedule Policy
          </h2>
          <div className="flex flex-col gap-5">
            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                Cancellation Window (hours before appointment)
              </label>
              <input
                type="number"
                value={settings.cancellation_hours}
                min="0"
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    cancellation_hours: e.target.value,
                  }))
                }
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-3 rounded-xl outline-none text-sm"
              />
              <p className="text-gray-400 text-xs mt-1">
                Clients can only request cancellation if their appointment is at least this many
                hours away. Currently: {settings.cancellation_hours} hours.
              </p>
            </div>

            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                Reschedule Window (hours before appointment)
              </label>
              <input
                type="number"
                value={settings.reschedule_hours}
                min="0"
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    reschedule_hours: e.target.value,
                  }))
                }
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 px-4 py-3 rounded-xl outline-none text-sm"
              />
              <p className="text-gray-400 text-xs mt-1">
                Clients can only request reschedule if their appointment is at least this many
                hours away.
              </p>
            </div>


            <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 text-xs text-orange-700 leading-relaxed">
              These policy rules are displayed to clients during cancellation/reschedule requests
              and in their booking confirmation notifications.
            </div>

            <button
              onClick={() =>
                saveSettings({
                  cancellation_hours: settings.cancellation_hours,
                  reschedule_hours: settings.reschedule_hours,
                })
              }
              className="self-start bg-gray-900 hover:bg-gray-800 text-white font-semibold px-8 py-3 rounded-xl text-sm transition-colors"
            >
              Save Cancellation Policy
            </button>
          </div>
        </div>
      )}

      {/* QR Payment */}
      {settings && tab === "payment" && (
        <div className="bg-white rounded-2xl border border-gray-200 card-shadow p-6">
          <h2 className="font-semibold text-gray-900 mb-5">QR Ph Payment Numbers</h2>
          <div className="flex flex-col gap-5">
            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                GCash Number
              </label>
              <input
                type="text"
                value={settings.qr_gcash_number ?? ""}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, qr_gcash_number: e.target.value }))
                }
                placeholder="09XXXXXXXXX"
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400 px-4 py-3 rounded-xl outline-none text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-gray-500 text-xs uppercase tracking-wider block mb-2">
                Maya Number
              </label>
              <input
                type="text"
                value={settings.qr_paymaya_number ?? ""}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, qr_paymaya_number: e.target.value }))
                }
                placeholder="09XXXXXXXXX"
                className="w-full bg-white border border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400 px-4 py-3 rounded-xl outline-none text-sm font-mono"
              />
            </div>

            <div className="border border-gray-200 rounded-2xl p-5 flex flex-col items-center gap-4">
              <p className="text-sm font-semibold text-gray-800">Official Bank / E-wallet QR Ph Image</p>
              <StudioPaymentQR cacheKey={qrRefresh} size={220} />
              <label className={`cursor-pointer text-sm rounded-xl px-5 py-3 border border-gray-200 bg-white hover:bg-gray-50 ${qrUploading ? "opacity-60 pointer-events-none" : ""}`}>
                {qrUploading ? "Uploading..." : "Upload Official Payment QR (JPG/PNG/WebP, max 5 MB)"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={qrUploading} onChange={async e => {
                  const file=e.target.files?.[0];
                  if(!file) return;
                  if(file.size > 5*1024*1024) { toast("Image is larger than 5 MB", "error"); e.target.value=""; return; }
                  setQrUploading(true);
                  try { await settingsApi.uploadPaymentQr(file); setQrRefresh(Date.now()); toast("Official payment QR uploaded successfully", "success"); }
                  catch(err) { toast(err.message || "Payment QR upload failed", "error"); }
                  finally { setQrUploading(false); e.target.value=""; }
                }} />
              </label>
              <p className="text-xs text-gray-500 text-center">Upload the QR image issued by the studio's bank or verified e-wallet. A QR generated from a phone number is not the same as a QR Ph merchant payment code.</p>
            </div>

            <button
              onClick={() =>
                saveSettings({
                  qr_gcash_number: settings.qr_gcash_number,
                  qr_paymaya_number: settings.qr_paymaya_number,
                })
              }
              className="self-start bg-gray-900 hover:bg-gray-800 text-white font-semibold px-8 py-3 rounded-xl text-sm transition-colors"
            >
              Save Payment Numbers
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

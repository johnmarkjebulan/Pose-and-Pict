import { useRef, useState } from "react";
import BookingScanner from "../../pages/admin/Scanner";

export default function StaffQrButton() {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);

  function showScanner() {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    setOpen(true);
  }
  function closeScanner() {
    dialog.current?.close();
    setOpen(false); // Unmount scanner immediately and release camera tracks.
  }
  return <>
    <button ref={trigger} type="button" onClick={showScanner} title="Scan booking QR" aria-label="Scan booking QR" aria-haspopup="dialog" className="pp-staff-qr-trigger">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M7 7h4v4H7zm6 0h4v4h-4zm-6 6h4v4H7zm6 0h2v2h2v2h-4z" />
      </svg>
    </button>
    <dialog ref={dialog} className="pp-staff-qr-dialog" aria-labelledby="staff-qr-title" onCancel={e=>{e.preventDefault();closeScanner();}} onClose={()=>{setOpen(false);trigger.current?.focus();}} onClick={e=>{if(e.target===dialog.current){const r=dialog.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeScanner();}}}>
      <div className="pp-staff-qr-heading">
        <div><h2 id="staff-qr-title" className="text-base font-semibold">Booking QR Scanner</h2><p className="text-xs text-gray-500 mt-1">Scan a client's booking or enter the tracking number.</p></div>
        <button type="button" onClick={closeScanner} aria-label="Close scanner" className="pp-staff-qr-trigger"> <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
      </div>
      {open && <BookingScanner autoOpen onChanged={()=>window.dispatchEvent(new Event("pose:session-changed"))} />}
    </dialog>
  </>;
}

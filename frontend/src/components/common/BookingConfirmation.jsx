import { formatTime12 } from "../../utils/timeDisplay.mjs";
import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
export const canShowConfirmation = a => Boolean(a?.qr_payload && ["pending","confirmed","rescheduled","checked_in","waiting","now_serving"].includes(a.status));
const canDownloadConfirmation = a => Boolean(a?.qr_payload && ["confirmed","rescheduled","checked_in","waiting","now_serving"].includes(a.status) && ["verified","fully_paid"].includes(a.payment_status) && Number(a.total_price)>0 && Math.round(Number(a.amount_paid)*100)>=Math.round(Number(a.total_price)*100));
export default function BookingConfirmation({appointment:a}){
 const qr=useRef(null);
 if(!canShowConfirmation(a))return null;
 function download(){
   if(!canDownloadConfirmation(a))return;
   const doc=document.implementation.createHTMLDocument("Pose & Pics — Booking Confirmation");
   const style=doc.createElement("style");style.textContent="body{font:16px system-ui,sans-serif;color:#222;max-width:620px;margin:40px auto;padding:24px}h1{font-size:28px}p{line-height:1.6}svg{display:block;margin:24px auto}@media print{body{margin:0}}";doc.head.append(style);
   const add=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;doc.body.append(el);};
   add("h1","POSE & PICS — Booking Confirmation");add("p","Tracking number: "+a.tracking_number);add("p","Package: "+(a.package?.name||"Photography session"));add("p",`Schedule: ${a.date} · ${formatTime12(a.time)} PHT`);add("p",`Full payment verified: ${Number(a.total_price).toLocaleString("en-PH",{style:"currency",currency:"PHP"})}`);add("p","Status: "+a.status.replaceAll("_"," "));
   const svg=qr.current?.querySelector("svg");if(!svg)return;doc.body.append(doc.importNode(svg,true));add("p","Present this booking QR at the studio. Subject to current booking status. This is a booking confirmation, not an official receipt or tax invoice.");
   const url=URL.createObjectURL(new Blob(["<!doctype html>\n",doc.documentElement.outerHTML],{type:"text/html;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download=`${a.tracking_number}-booking-confirmation.html`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <div className="flex flex-col items-center gap-3"><div ref={qr} className="bg-white rounded-lg p-3" style={{background:"#fff"}}><QRCodeSVG value={a.qr_payload} size={168} bgColor="#ffffff" fgColor="#000000" marginSize={4}/></div>{canDownloadConfirmation(a) && <button type="button" onClick={download} className="border rounded-lg px-4 py-2 text-sm font-semibold">Download Booking Confirmation</button>}<p className="text-xs text-gray-500 text-center">Your booking QR identifies your reservation. Full payment verification is still required before check-in.</p></div>;
}

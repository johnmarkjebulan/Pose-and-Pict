import { useEffect, useRef, useState } from "react";
import { authApi } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function ProfilePicture() {
  const { toast } = useToast();
  const { user } = useAuth();
  const accountId = user?.id;
  function announce(image) {
    window.dispatchEvent(new CustomEvent("sp:profile-picture-changed", { detail: { accountId, image } }));
  }
  const input = useRef(null);
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    authApi.getProfilePicture().then(({image}) => { if (active) setImage(image); })
      .catch(err => { if (active) setError(err.message || "Could not load profile picture."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busy) return;
    if (!TYPES.includes(file.type) || file.size > MAX_BYTES || !file.size) {
      toast("Choose a JPG, PNG or WebP picture, up to 5 MB.", "error"); return;
    }
    setBusy(true); setError("");
    const objectUrl = URL.createObjectURL(file);
    try {
      const preview = new Image(); preview.src = objectUrl;
      await preview.decode();
      const result = await authApi.uploadProfilePicture(file);
      setImage(result.image); announce(result.image); toast("Profile picture saved.", "success");
    } catch (err) { setError(err.message || "Unable to upload picture."); }
    finally { URL.revokeObjectURL(objectUrl); setBusy(false); }
  }
  async function remove() {
    if (busy) return;
    setBusy(true); setError("");
    try { await authApi.removeProfilePicture(); setImage(null); announce(null); toast("Profile picture removed.", "success"); }
    catch (err) { setError(err.message || "Unable to remove picture."); }
    finally { setBusy(false); }
  }
  return <div className="mb-6 pb-6 border-b border-gray-100">
    <div className="flex flex-wrap items-center gap-4">
      <div className="w-20 h-20 rounded-full overflow-hidden bg-gray-100 border border-gray-200 grid place-items-center shrink-0">
        {image ? <img src={image} alt="Your profile picture" className="w-full h-full object-cover"/> : <svg className="w-9 h-9 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-label="Default profile picture"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0116 0v2"/></svg>}
      </div>
      <div className="flex-1 min-w-[180px]">
        <p className="font-semibold text-sm mb-2">Profile Picture</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={()=>input.current?.click()} className="bg-gray-900 text-white rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50">{busy?"Please wait…":image?"Change Photo":"Upload Photo"}</button>
          <button type="button" disabled={busy||(!image&&!error)} onClick={remove} className="border border-gray-200 rounded-lg px-3 py-2 text-xs disabled:opacity-40">Remove</button>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} className="hidden" aria-label="Choose profile picture" />
        <p className="text-gray-500 text-xs mt-2">JPG, PNG, WEBP · Maximum 5 MB</p>
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-red-600 mt-3">{error}</p>}
  </div>;
}

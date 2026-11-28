import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { authApi } from "../../services/api";

// Fetch visible portraits only. No private photos are written to browser storage.
const pending = new Map();
function fetchPhoto(viewerId, id, replyFeedbackId) {
  const key = `${viewerId}:${id}:${replyFeedbackId || "directory"}`;
  if (!pending.has(key)) pending.set(key, (replyFeedbackId ? authApi.viewFeedbackReplyPicture(replyFeedbackId) : viewerId === id ? authApi.getProfilePicture() : authApi.viewProfilePicture(id)).finally(() => pending.delete(key)));
  return pending.get(key);
}
export default function PersonAvatar({ id, name = "", size = 32, replyFeedbackId }) {
  const { user } = useAuth();
  const viewerId = user?.id;
  const ref = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (visible) return;
    if (!window.IntersectionObserver) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "100px" });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!visible || !id || !viewerId) return;
    let live = true, revision = 0;
    const load = () => {
      const request = ++revision;
      fetchPhoto(viewerId,id,replyFeedbackId).then(({image,accountId}) => { if (live && request === revision) setPhoto({viewerId,id,replyFeedbackId,image:replyFeedbackId && accountId !== id ? null : image}); })
      .catch(() => { if (live && request === revision) setPhoto({viewerId,id,replyFeedbackId,image:null}); });
    };
    const changed = e => { if (e.detail?.accountId === id && viewerId === id) { revision++; setPhoto({viewerId,id,replyFeedbackId,image:e.detail.image || null}); } };
    window.addEventListener("sp:profile-picture-changed", changed);
    load();
    return () => { live = false; window.removeEventListener("sp:profile-picture-changed", changed); };
  }, [id,viewerId,visible,replyFeedbackId]);
  const image = photo?.id === id && photo?.viewerId === viewerId && photo?.replyFeedbackId === replyFeedbackId ? photo.image : null;
  return <span ref={ref} className="pp-person-avatar" style={{width:size,height:size,flexBasis:size}} aria-hidden="true">
    {image ? <img src={image} alt="" onError={()=>setPhoto({viewerId,id,replyFeedbackId,image:null})}/> : <span>{name?.trim()?.charAt(0)?.toUpperCase() || <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0114 0v1"/></svg>}</span>}
  </span>;
}

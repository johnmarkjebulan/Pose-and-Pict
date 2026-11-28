import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { authApi } from "../../services/api";

export default function AccountBadge({ role }) {
  const { user } = useAuth();
  const accountId = user?.id;
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      authApi.getProfilePicture().then(({ image }) => {
        if (active && request === revision) setPhoto({ accountId, image });
      }).catch(() => {
        if (active && request === revision) setPhoto({ accountId, image: null });
      });
    };
    const onPhotoChanged = (event) => {
      if (event.detail?.accountId !== accountId) return;
      // An earlier GET must not overwrite a newly saved or removed picture.
      revision++;
      setPhoto({ accountId, image: event.detail.image || null });
    };
    window.addEventListener("sp:profile-picture-changed", onPhotoChanged);
    refresh();
    return () => {
      active = false;
      window.removeEventListener("sp:profile-picture-changed", onPhotoChanged);
    };
  }, [accountId]);
  const image = accountId && photo?.accountId === accountId ? photo.image : null;
  const label = role === "admin" ? "Admin" : role === "staff" ? "Staff" : "Client";
  return (
    <Link to={`/${role}/settings`} className="pp-role-indicator pp-account-badge shrink-0" aria-label={`${label} account settings`} title="Account settings">
      <span className="pp-account-avatar" aria-hidden="true">
        {image ? <img src={image} alt="" onError={() => setPhoto({ accountId, image: null })} /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0114 0v1"/></svg>}
      </span>
      <span>{label}</span>
    </Link>
  );
}

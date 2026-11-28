import { useContentFade } from "../../utils/useContentFade";
import { Outlet, Link, useLocation, Navigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import NotificationBell from "../common/NotificationBell";
import AccountBadge from "../common/AccountBadge";

const Icon = ({ d }) => (
  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const items = [
  ["/client/dashboard", "Dashboard", "M3 12l2-2 7-7 7 7M5 10v10h4v-6h6v6h4V10"],
  ["/client/posts", "Studio Posts", "M4 16l4-4a3 3 0 014 0l4 4m-2-2 1-1a3 3 0 014 0l1 1M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"],
  ["/client/book", "Book a Session", "M12 4v16m8-8H4"],
  ["/client/bookings", "My Bookings", "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"],
  ["/client/payments", "My Payments", "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"],
  ["/client/feedback", "Feedback", "M11.049 2.927l1.519 4.674h4.915l-3.976 2.888 1.519 4.674L12 12.275 8.974 15.163l1.519-4.674L6.517 7.601h4.915l1.519-4.674z"],
];

export default function ClientLayout() {
  const { user, isClient, authReady } = useAuth();
  const location = useLocation();
  const pageFade = useContentFade(`${location.pathname}:${user?.id ?? ""}:${authReady}`, 450);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!authReady && !user) return <div className="pp-portal min-h-screen" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isClient) return <Navigate to={user?.role === "staff" ? "/staff/dashboard" : "/admin/dashboard"} replace />;

  const current = items.find(([path]) => path === location.pathname || (path === "/client/bookings" && location.pathname === "/client/appointments"));

  return (
    <div className="pp-portal min-h-screen flex bg-gray-100">
      <aside className={`pp-sidebar fixed inset-y-0 left-0 z-50 w-60 flex flex-col transform transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:flex`}>
        <div className="h-16 flex items-center px-5 border-b border-white/5 shrink-0">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-white font-bold text-xs">SP</div>
            <div><p className="text-white font-semibold text-xs">Pose and Pics</p></div>
          </Link>
        </div>
        <nav className="flex-1 min-h-0 px-3 py-4 overflow-y-auto">
          <p className="text-white/25 text-[9px] font-bold uppercase tracking-[0.15em] px-3 mb-2">NAVIGATION</p>
          {items.map(([path, label, d]) => {
            const active = location.pathname === path || (path === "/client/bookings" && location.pathname === "/client/appointments");
            return <Link key={path} to={path} onClick={() => setSidebarOpen(false)} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg mb-0.5 text-xs font-medium transition-colors ${active ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5 hover:text-white/80"}`}><span className={active ? "text-amber-400" : "text-white/30"}><Icon d={d} /></span>{label}</Link>;
          })}
        </nav>
        <div className="px-3 py-2 shrink-0 border-t border-white/10">
          <Link to="/client/settings" onClick={() => setSidebarOpen(false)} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${location.pathname === "/client/settings" ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/5"}`}>
            <span className="text-amber-400"><Icon d="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" /></span>
            <span className="flex-1 min-w-0"><span className="block">Settings</span></span>
          </Link>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-30 shrink-0">
          <button className="lg:hidden text-gray-500 hover:text-gray-900" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex-1 min-w-0"><h1 className="text-gray-900 font-semibold text-sm truncate">{location.pathname.endsWith("/settings") ? "Settings" : current?.[1] || "Client Portal"}</h1><p className="text-gray-400 text-xs hidden sm:block">Pose and Pics Photography Studio</p></div>
          <NotificationBell role="client" />
          <AccountBadge role="client" key={user.id} />
        </header>
        <main ref={pageFade} className="portal-canvas flex-1 p-4 sm:p-6 overflow-y-auto"><Outlet /></main>
      </div>
    </div>
  );
}

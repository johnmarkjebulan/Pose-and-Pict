import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ToastProvider } from "./contexts/ToastContext";
import ErrorBoundary from "./components/common/ErrorBoundary";

import PublicLayout from "./components/layout/PublicLayout";
import ClientLayout from "./components/layout/ClientLayout";
import AdminLayout from "./components/layout/AdminLayout";
import StaffLayout from "./components/layout/StaffLayout";

import Landing from "./pages/public/Landing";
import Login from "./pages/public/Login";
import Register from "./pages/public/Register";

const ClientDashboard = lazy(() => import("./pages/client/Dashboard"));
const Book = lazy(() => import("./pages/client/Book"));
const ClientAppointments = lazy(() => import("./pages/client/Appointments"));
const ClientBookings = lazy(() => import("./pages/client/Bookings"));
const ClientPayments = lazy(() => import("./pages/client/Payments"));
const ClientNotifications = lazy(() => import("./pages/client/Notifications"));
const ClientFeedback = lazy(() => import("./pages/client/Feedback"));
const ClientProfile = lazy(() => import("./pages/client/Profile"));
const ClientPosts = lazy(() => import("./pages/client/Posts"));

const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminAppointments = lazy(() => import("./pages/admin/Appointments"));
const AdminQueue = lazy(() => import("./pages/admin/Queue"));
const AdminClients = lazy(() => import("./pages/admin/Clients"));
const AdminPackages = lazy(() => import("./pages/admin/Packages"));
const AdminSchedules = lazy(() => import("./pages/admin/Schedules"));
const AdminPayments = lazy(() => import("./pages/admin/Payments"));
const AdminNotifications = lazy(() => import("./pages/admin/Notifications"));
const AdminFeedback = lazy(() => import("./pages/admin/Feedback"));
const AdminAnalytics = lazy(() => import("./pages/admin/Analytics"));
const AdminSettings = lazy(() => import("./pages/admin/Settings"));
const AdminPosts = lazy(() => import("./pages/admin/Posts"));
const AdminStaff = lazy(() => import("./pages/admin/Staff"));

const StaffDashboard = lazy(() => import("./pages/staff/Dashboard"));
const StaffAppointments = lazy(() => import("./pages/staff/Appointments"));
const StaffClients = lazy(() => import("./pages/staff/Clients"));
const StaffPosts = lazy(() => import("./pages/staff/Posts"));
const StaffFeedback = lazy(() => import("./pages/staff/Feedback"));

export default function App() {
  return <BrowserRouter><ErrorBoundary><AuthProvider><ToastProvider><Suspense fallback={<div role="status" className="p-6 text-sm text-gray-500">Loading page…</div>}><Routes>
    <Route element={<PublicLayout />}><Route path="/" element={<Landing />} /><Route path="/packages" element={<Landing />} /></Route>
    <Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} />

    <Route element={<ClientLayout />}>
      <Route path="/client/dashboard" element={<ClientDashboard />} />
      <Route path="/client/posts" element={<ClientPosts />} />
      <Route path="/client/book" element={<Book />} />
      <Route path="/client/appointments" element={<ClientAppointments />} />
      <Route path="/client/bookings" element={<ClientBookings />} />
      <Route path="/client/payments" element={<ClientPayments />} />
      <Route path="/client/notifications" element={<ClientNotifications />} />
      <Route path="/client/feedback" element={<ClientFeedback />} />
      <Route path="/client/profile" element={<Navigate to="/client/settings" replace />} />
      <Route path="/client/settings" element={<ClientProfile />} />
    </Route>

    <Route element={<AdminLayout />}>
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/posts" element={<AdminPosts />} />
      <Route path="/admin/staff" element={<AdminStaff />} />
      <Route path="/admin/appointments" element={<AdminAppointments />} />
      <Route path="/admin/queue" element={<AdminQueue />} />
      <Route path="/admin/clients" element={<AdminClients />} />
      <Route path="/admin/packages" element={<AdminPackages />} />
      <Route path="/admin/schedules" element={<AdminSchedules />} />
      <Route path="/admin/payments" element={<AdminPayments />} />
      <Route path="/admin/notifications" element={<AdminNotifications />} />
      <Route path="/admin/feedback" element={<AdminFeedback />} />
      <Route path="/admin/analytics" element={<AdminAnalytics />} />
      <Route path="/admin/reports" element={<Navigate to="/admin/analytics?export=1" replace />} />
      <Route path="/admin/activity-logs" element={<Navigate to="/admin/settings?tab=activity" replace />} />
      <Route path="/admin/scanner" element={<Navigate to="/admin/queue" replace />} />
      <Route path="/admin/settings" element={<AdminSettings />} />
    </Route>

    <Route element={<StaffLayout />}>
      <Route path="/staff/dashboard" element={<StaffDashboard />} />
      <Route path="/staff/settings" element={<ClientProfile />} />
      <Route path="/staff/queue" element={<AdminQueue />} />
      <Route path="/staff/appointments" element={<StaffAppointments />} />
      <Route path="/staff/scanner" element={<Navigate to="/staff/queue" replace />} />
      <Route path="/staff/clients" element={<StaffClients />} />
      <Route path="/staff/posts" element={<StaffPosts />} />
      <Route path="/staff/feedback" element={<StaffFeedback />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense></ToastProvider></AuthProvider></ErrorBoundary></BrowserRouter>;
}

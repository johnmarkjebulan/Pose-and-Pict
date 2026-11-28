export const APPOINTMENT_FILTERS = [
  { key: "all", label: "All", statuses: null },
  { key: "pending", label: "Pending", statuses: ["pending"] },
  { key: "upcoming", label: "Upcoming", statuses: ["confirmed", "rescheduled"] },
  { key: "in-progress", label: "In Progress", statuses: ["checked_in", "waiting", "now_serving"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "requests", label: "Requests", statuses: ["cancellation_requested", "reschedule_requested"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled", "rejected", "no_show"] },
];
export function matchesAppointmentFilter(status, key) {
  const filter = APPOINTMENT_FILTERS.find(item => item.key === key);
  return Boolean(filter && (filter.statuses === null || filter.statuses.includes(status)));
}

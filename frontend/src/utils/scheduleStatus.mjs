const neutral = "text-gray-500 bg-gray-50 border-gray-200";
const danger = "text-red-600 bg-red-50 border-red-200";
const warning = "text-amber-700 bg-amber-50 border-amber-200";
const success = "text-emerald-700 bg-emerald-50 border-emerald-200";
export function slotStatus(slot) {
  if (slot.blocked) return { label: "Blocked", color: danger };
  if (slot.reason === "Past time") return { label: "Past", color: neutral };
  if (slot.reason === "Slot capacity reached") return { label: "Reserved", color: danger };
  if (slot.reason === "Daily capacity reached") return { label: "Daily Limit Reached", color: warning };
  if (slot.reason === "Preparation buffer") return { label: "Preparation Buffer", color: warning };
  if (slot.reason === "Schedule conflict") return { label: "Schedule Conflict", color: warning };
  if (slot.reason) return { label: slot.reason, color: neutral };
  // Do not guess a reason if the API did not supply one.
  if (slot.available === false || slot.remaining <= 0) return { label: "Unavailable", color: neutral };
  if (slot.remaining < slot.capacity) return { label: "Limited", color: warning };
  return { label: "Available", color: success };
}

const { isValidDateKey } = require("./dateTime");

const EARLY_MINUTES = 5;
const LATE_MINUTES = 15;

function scheduledTime(appt) {
    const date = String(appt?.date || "");
    const time = String(appt?.time || "");

    if (!isValidDateKey(date)) return NaN;

    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {
        return NaN;
    }

    const fullTime = time.length === 5
        ? time + ":00"
        : time;

    return new Date(
        date + "T" + fullTime + "+08:00"
    ).getTime();
}

function arrivalError(appt, role, now = Date.now()) {
    const scheduled = scheduledTime(appt);

    if (!Number.isFinite(scheduled)) {
        return "Invalid appointment schedule.";
    }

    const difference = (now - scheduled) / 60000;

    if (difference < -EARLY_MINUTES && role !== "admin") {
        return "Check-in opens 5 minutes before the appointment.";
    }

    if (difference > LATE_MINUTES && role !== "admin") {
        return "Late arrival. Admin approval is required.";
    }

    return null;
}

function earlyStartError(appt, now = Date.now()) {
    const scheduled = scheduledTime(appt);

    if (!Number.isFinite(scheduled)) {
        return "Invalid appointment schedule.";
    }

    if (now < scheduled) {
        return "The photo session cannot start before its booked time.";
    }

    return null;
}

function identityError(confirmed) {
    return confirmed === true
        ? null
        : "Verify the client identity and physical presence first.";
}

function staffActionError(user, assignedStaffId) {
    if (user?.role === "admin") return null;

    if (user?.role !== "staff") {
        return "Unauthorized session action.";
    }

    if (!assignedStaffId) {
        return "This session must be assigned by an Admin first.";
    }

    if (assignedStaffId !== user.id) {
        return "You can only manage your assigned sessions.";
    }

    return null;
}

module.exports = {
    scheduledTime,
    arrivalError,
    earlyStartError,
    identityError,
    staffActionError
};

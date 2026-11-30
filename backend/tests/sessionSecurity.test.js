const test = require("node:test");
const assert = require("node:assert/strict");

const {
    scheduledTime,
    arrivalError,
    earlyStartError,
    identityError,
    staffActionError
} = require("../src/utils/sessionSecurity");

const appt = {
    date: "2026-12-01",
    time: "14:00"
};

const start = scheduledTime(appt);
const minute = 60000;

test("Rejects check-in more than 5 minutes early", () => {
    assert.ok(arrivalError(appt, "staff", start - 6 * minute));
});

test("Allows check-in exactly 5 minutes early", () => {
    assert.equal(arrivalError(appt, "staff", start - 5 * minute), null);
});

test("Admin can approve early arrival", () => {
    assert.equal(arrivalError(appt, "admin", start - 30 * minute), null);
});

test("Allows scheduled check-in", () => {
    assert.equal(arrivalError(appt, "staff", start), null);
});

test("Allows check-in within late allowance", () => {
    assert.equal(arrivalError(appt, "staff", start + 15 * minute), null);
});

test("Staff cannot approve excessively late arrivals", () => {
    assert.ok(arrivalError(appt, "staff", start + 16 * minute));
});

test("Admin may approve late arrivals", () => {
    assert.equal(arrivalError(appt, "admin", start + 16 * minute), null);
});

test("Invalid schedule is rejected", () => {
    assert.ok(arrivalError({ date: "invalid", time: "14:00" }, "admin", start));
});

test("Cannot start early", () => {
    assert.ok(earlyStartError(appt, start - minute));
});

test("Can start at scheduled time", () => {
    assert.equal(earlyStartError(appt, start), null);
});

test("Waiting clients can start after their scheduled time", () => {
    assert.equal(earlyStartError(appt, start + 60 * minute), null);
});

test("Identity confirmation is mandatory", () => {
    assert.ok(identityError(false));
    assert.ok(identityError(undefined));
    assert.ok(identityError("true"));
    assert.equal(identityError(true), null);
});

test("Assigned staff can manage their session", () => {
    assert.equal(
        staffActionError({ role: "staff", id: "staff-1" }, "staff-1"),
        null
    );
});

test("Staff cannot manage another staff assignment", () => {
    assert.ok(
        staffActionError({ role: "staff", id: "staff-1" }, "staff-2")
    );
});

test("Staff cannot start unassigned sessions", () => {
    assert.ok(
        staffActionError({ role: "staff", id: "staff-1" }, null)
    );
});

test("Admin retains session control", () => {
    assert.equal(staffActionError({ role: "admin" }, null), null);
});

test("Clients cannot manage sessions", () => {
    assert.ok(staffActionError({ role: "client" }, null));
});

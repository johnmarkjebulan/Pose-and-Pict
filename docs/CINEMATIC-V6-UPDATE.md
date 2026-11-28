# Pose & Pics Cinematic V6
Base: V5 Consolidated Staff Assignment. No walk-in booking. No schema changes, database resets, new role permissions or new dependencies.

## Changes
- Admin Dashboard: four operational cards, today's schedule and needs-attention links. Verified revenue uses Philippine verification date (legacy submission timestamp fallback).
- Reports: available from Analytics > Export Report; existing CSV types retained. Date selection starts with the applied analytics range. Catalog export is not date-based. Activity Logs: Settings tab. Old routes redirect.
- Appointment reminders: confirmed, fully paid appointments, within 24 hours and 1 hour before schedule. In-app notices only, checked by the running backend every 30 seconds. Stable notification UUIDs prevent duplicate creation across restarts. Missed intervals are not replayed after they expire.
- Staff assignment: admin-only availability endpoint uses the same overlapping assignment logic as saving an assignment. It reflects scheduled conflicts, not employee attendance or working hours. Server validation remains authoritative.
- Session warnings: at 5 minutes, 1 minute and scheduled end; visible countdown warning and in-app notice to active admins and assigned active staff. Sessions must be completed manually. No automatic completion, even if an old environment flag was enabled.
- Booking confirmation: printable, downloadable self-contained HTML containing the existing signed booking QR, schedule, verified amount and tracking number. Not an official receipt. Validity still checked by server. Do not share QR publicly.
- Booking Calendar: whole-day closure uses a reserved ALL_DAY entry in the existing schedules table. Preserves slot overrides. Blocks all default/special slots and refuses closure if any capacity-occupying booking exists, including completed records. Booking creation and rescheduling use the same settings-row lock as closure. Unblocking removes only this special entry. No migration required. Use V6 or later while whole-day closures exist; older versions do not interpret this entry.
- Staff sidebar: My Assigned Sessions default filter, optional all authorized appointments, client directory accessible from appointments; other functions remain.
- Client Dashboard: current/next session, payment attention, QR confirmation and shortcuts; removed redundant totals.

## Local verification
Extract separately. Copy the working V5 backend/.env and backend/uploads privately. Start MySQL in XAMPP, stop previous backend and frontend, run npm ci, npm run dev:backend and npm run dev:frontend in separate terminals. Do not reset database or expose credentials. Run npm run test:backend and npm run build.

Test with a backup/development database and separate admin/staff/client accounts:
1. Check homepage intro, 7-second slides, package pictures, pagination, and responsive layout. These files were preserved.
2. Verify Analytics filters and CSV; open Activity Logs from Settings and test logout.
3. Create an online booking, submit full payment, verify as admin, assign staff; overlapping assignment must fail. Confirm client cannot create staff/admin bookings or approve payments.
4. Test booking confirmation download, offline QR display and authorized QR check-in. Test payment history and rejected-proof resubmission.
5. On an empty future date, block whole day and verify both calendar/month and direct booking requests reject all slots; unblock and confirm prior slot overrides remain. Attempt blocking with existing bookings; expect rejection and no changes to records.
6. Use a test appointment near each reminder threshold, leave server running, and check notification timestamps and deduplication after refresh/restart. Do not change system clock for production records.
7. Start a test session and confirm warnings at 5m, 1m and expiry, without automatic completion. Manually complete it, check queue and appointment history.
8. Confirm staff sidebar/assigned sessions, client current session and QR, and all roles' Settings on desktop and mobile.

## Verified in revision environment
35/35 Node regression tests passed (unit tests and source contracts, not end-to-end MySQL tests). Source JS/JSX syntax and relative imports checked. API route modules loaded using available dependencies. Production build attempted but unavailable native Linux Rolldown binding prevented bundling; live MySQL/browser/camera tests were not performed. Existing Windows lockfile retained.

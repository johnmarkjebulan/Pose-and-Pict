# Cinematic V6 Final Polished

Base: `Pose-and-Pics-Cinematic-V6-Complete.zip`.

## Changes

- Admin, Staff and Client top bars now show one role label instead of repeated initials and usernames. Notification bell and Staff dashboard QR scanner remain. Settings remains fixed outside the scrolling sidebar.
- All three roles share the same account settings form. Profile pictures are uploaded, changed and removed independently of personal details, password changes and logout. The Admin still has the additional studio settings and Activity Logs tabs.
- Profile pictures accept JPG, PNG and WebP up to 5 MB. The API validates the image signature and basic structure, requires the active authenticated account and ignores user IDs supplied by callers. The browser additionally checks that the image can be decoded. Runtime pictures are stored privately in `backend/uploads/profile-pictures/`, keyed by the account UUID, with atomic replacement. No user table changes are required. The API does not expose other users' pictures or include image contents in cached login information.
- Booking Calendar explanatory cards removed; calendar, special overrides, reset and whole-day protection retained.
- Packages: removed All Status dropdown and package Status column; kept package search, images, Edit/Delete and booking-history protection. Original catalog image fallback is used in the admin table. Add-on availability controls remain separate and unchanged; existing inactive packages are not silently reactivated.
- Clients: removed search, added 12-record pagination, retained client records and details.
- Queue: already had no general search input in the base V6; kept the three stages, staff assignment, check-in, countdown and manual completion. QR manual tracking lookup intentionally remains.
- Appointments: removed search, grouped status filters into All, Pending, Upcoming, In Progress, Completed, Requests, Cancelled. Individual database statuses, actions and status badges are unchanged. Upcoming includes confirmed/rescheduled; In Progress includes checked_in/waiting/now_serving; Requests includes cancellation_requested/reschedule_requested; Cancelled includes cancelled/rejected/no_show.
- Existing booking, payment, reminders, analytics, staff assignment, studio photography, and cinematic opening assets retained. No walk-in booking, partial-payment feature, digital delivery or automatic completion introduced.

## Upgrade and run on Windows

1. Extract this ZIP to a new directory and keep the previous working copy. Back up the existing MySQL database and runtime files before upgrading. No database migration or reset is necessary for these changes.
2. Copy the private `backend/.env` from the working V6 installation to the new `backend/.env`. Never commit or share it.
3. Copy the existing private `backend/uploads/` contents into the new installation to preserve receipts and profile pictures. The prior bundled payment QR is intentionally excluded from this release. Restore only the official studio bank/e-wallet QR or upload the verified official QR via Admin Settings. Do not use a school ID/test QR for real customer payments.
4. Start XAMPP MySQL and stop the old backend/frontend terminals. From the extracted project root run `npm ci`.
5. Terminal 1: `npm run dev:backend`. Terminal 2: `npm run dev:frontend`. Open the URL Vite prints.
6. Terminal 3: `npm run test:backend`, then `npm run build`.

## Verification performed

- 39/39 Node regression tests passed, including four new tests for profile format validation, authenticated HTTP upload/replacement/removal with isolated accounts, grouped filter mapping and source-level interface checks. HTTP tests use temporary storage and mocked account database lookups; they do not contact a real database.
- 132 JS/JSX/MJS files parsed with TypeScript parser: zero syntax diagnostics.
- 324 relative import references resolved; 3 CSS files parsed successfully.
- API route modules loaded successfully without connecting to MySQL.
- 25 original studio photos are byte-identical to V6.
- Production build attempted: unavailable Linux-native Rolldown binding in the supplied dependency cache (Windows-only cached binary). Lockfiles and dependency versions remain unchanged. Run the build after `npm ci` on your Windows laptop.

## Local acceptance checklist (not yet verified in a real browser or MySQL)

- Login with each role; check role label, fixed Settings, notification bell and Staff QR icon.
- Upload a valid JPG, PNG or WebP; refresh, log out and log back in. Change the photo, then remove it. Try an invalid file and a file larger than 5 MB. Check the old picture remains after an invalid upload.
- Edit personal details, change password, logout. Verify Activity Logs only appear in Admin Settings.
- Click all seven appointment filters and verify individual status badges and actions remain correct.
- Check Clients pagination, package search/Edit/Delete and historical booking protection. Confirm add-on controls still work.
- Verify calendar override/reset and whole-day blocking; check that an existing appointment cannot be accidentally blocked.
- Verify the full online-only client booking and full payment workflow with the official payment QR, Admin verification, staff assignment, scanner/manual lookup, check-in, queue, countdown and manual completion; check receipt history and rejected-payment resubmission.
- Verify notifications, reminder intervals, analytics date range, export, homepage animations and package pagination.
- Check desktop/mobile layout; test camera on HTTPS or localhost. Review local production build output.

Profile picture files and payment receipts are local persistent files. Keep the uploads directory across upgrades. A cloud deployment will require a durable private storage solution; this release targets the existing local XAMPP workflow.

## Admin cleanup revision
- Removed the Packages and Payments general search inputs and their unused search state. Package and add-on tabs, package actions, payment status filters, receipt review and verification are retained.
- Regression suite: 39/39 passed. Both changed JSX files parsed successfully. Production build attempt was blocked by the existing local Vite executable permissions; verify on Windows after `npm ci`.

# Cinematic V5 — Consolidated revision

Base: Pose-and-Pics-Cinematic-V5-Complete-Updated.zip. No database reset, schema change or dependency version change. Existing original studio assets are retained. Copy the original private backend/.env and any private uploads from the running project (do not share them). Example environment files are included for fresh setup.

## Changes
- Client My Payments is read-only transaction history (search/status filtering and authenticated receipt viewer). Payment date and submission timestamp are distinct; existing database does not record the exact bank transfer time. Unfinished bookings and rejected proofs can be submitted from My Bookings using the same full-payment form, without another appointment. A rejected reference can be reused for the same appointment only; accepted references remain blocked.
- Client and Staff share personal settings (edit profile, password, logout). Settings is pinned outside the scrollable sidebar navigation; existing /client/profile redirects to Settings. Staff QR remains in dashboard top bar.
- Admin/Staff queue has Confirmed / Upcoming, In Queue and Ongoing Session, in that order. Upcoming is date-filtered; waiting and ongoing remain live. Check-in requires a paid, confirmed appointment scheduled today. Queue check-in and start operations use the existing StudioSettings singleton row as a transaction lock; only one active session may start at a time, and the first waiting client must be served first. Legacy Admin check-in/start actions call the same guarded operations. No schema migration required.
- Client status labels and 10-second appointment polling align with queue; existing session countdown and notifications remain. Admin and Staff update from the same database. Polling is near-real-time, not WebSocket push.
- Booking and public package cards share four-per-page pagination and display uploaded images, stored image URLs or the matching existing original flyer. The public catalog refreshes on entry, window focus and periodically while open. The existing 4-step booking, 4-second intro, 7-second slideshow, and 65/35 About layout are preserved. Public slideshow suspends during package interaction.

## Verification
- Node regression tests: 26 passed (unit and source-contract checks, not live MySQL or browser end-to-end tests).
- Full Vite build attempted; cannot run with the available Windows-only dependency installation on Linux (missing @rolldown/binding-linux-x64-gnu). Run npm ci and npm run build on the target Windows computer.
- Verify original payment QR under Admin Settings before receiving actual payments. Do not use test/school ID QR codes for payments.

## Local acceptance checklist
1. Extract separately and copy original backend/.env and private backend/uploads. Start XAMPP MySQL. Stop old Node/Vite processes. Run npm ci, npm run test:backend and npm run build.
2. Start npm run dev:backend and npm run dev:frontend in separate terminals. Open Vite's printed URL.
3. Open homepage and refresh: 4-second intro, 7-second transitions; verify package image pagination, touch/mouse swipe and About layout. Test on a narrow viewport.
4. Register/login a test client; select package on second page, navigate back/next, select date/time, enter details, verify full total and submit proof in step 4. Test an unavailable slot. Verify receipt history and search/filter.
5. As Admin reject test receipt; as client resubmit from My Bookings (same reference allowed after rejection for this booking only). Verify as Admin; confirm appointment. Check notification timestamp. Verify that client cannot approve payment.
6. On scheduled day, use Admin Queue or Staff dashboard scanner to check in. Verify duplicate check-in is blocked, queue number appears on client, and only first waiting client can start. Verify countdown, prevent concurrent starts, complete session; completed record remains in Appointments. Confirm camera stops after dialog closes.
7. Verify Settings is pinned on all roles, profile update, password change and logout. Verify analytics date range and package deletion guard. Use test data and back up existing database first.

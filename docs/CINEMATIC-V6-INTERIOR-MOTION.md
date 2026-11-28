# Cinematic V6 — Interior Motion

Base: V6 About Updated (graduation portrait, feedback reply profiles and prior revisions retained).

## Changes
- Login and registration photo/form entrance: 500–550 ms. Button press feedback: 180 ms, without a deliberate navigation or submit delay.
- Admin, Staff and Client: 450 ms opacity entrance on route changes. Sidebar and header remain mounted; no keyed outlet remount.
- Booking steps, package paging, appointment/payment/feedback filters, calendar selection, settings tabs and analytics results: 320–350 ms content fades on the corresponding user action or result load.
- Notification popover, QR dialog, appointment/receipt dialogs and newly mounted queue records use a short entrance fade. Stable polling rows and countdown ticks do not trigger route animation.
- Reduced-motion preference disables these animations. Existing four-second homepage intro and seven-second slide timing unchanged.
- No backend production code, dependencies, database schema or private credentials changed.

## Verification
- `npm run test:backend`: 47 tests passed, including two motion checks (mocked Web Animations API and static integration checks).
- Parsed 139 JavaScript/JSX/MJS files, 3 CSS files and checked 366 relative imports; no errors.
- Vite build attempted; blocked by unavailable native Rolldown binding in the Linux test environment. Browser visual, camera and live database tests remain unverified.

## Local setup (Windows)
Extract to a separate folder. Copy the working `backend/.env` and private `backend/uploads/` from V6 About Updated. Start MySQL in XAMPP. Stop previous backend/frontend terminals. Run `npm ci` from the project root, then `npm run dev:backend` and `npm run dev:frontend` in separate terminals. Open the Vite URL. Run `npm run test:backend` and `npm run build` for local verification.

## Browser checklist
Open Login, navigate to Create Account and back; log in as each role, click sidebar links, Settings tabs and notifications, and open/close details and QR dialogs. Confirm that content fades smoothly without blocking clicks. Check appointment/payment filters, booking step/pagination navigation and analytics range updates. Confirm that typing, polling, countdown and camera state are not interrupted. Test reduced-motion setting, mobile layout and homepage intro. Do not use real payment data during testing.

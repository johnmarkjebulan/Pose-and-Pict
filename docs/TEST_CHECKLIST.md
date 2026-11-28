# Regression checklist (run on your own XAMPP instance)

- [ ] Backend `/health` and Vite open, no crashes in either terminal.
- [ ] Login as Admin, Staff and Client; unauthorized roles cannot open protected data.
- [ ] Client registration and login work; no Brevo verification is expected.
- [ ] Admin package editing and scheduling changes appear to Client.
- [ ] Client booking saves to XAMPP MySQL and appears in Admin/Staff schedules.
- [ ] Client payment proof upload succeeds; Admin sees the image and can verify it.
- [ ] Client sees booking QR; Admin or Staff verifies and starts the session.
- [ ] Duplicate QR scans do not start a second session.
- [ ] Admin and staff can open the QR scanner from Queue, verify a fully paid booking, and start/complete the session. Client sees the correct status and countdown.
- [ ] Client feedback with all five visible ratings submits; Admin and Staff views load.
- [ ] Notifications, posts, analytics and reports work without `429` loops.
- [ ] Client can open site on another device using the Wi-Fi IP; API requests load through Vite proxy.
- [ ] Browser camera QR scanning is tested in a secure context (HTTPS/localhost) if needed.

**Before testing payment proofs:** Back up the database and private uploads. Do not use real payment information during demos if avoidable.

## V5 workflow changes

- [ ] Admin Settings → My Profile → Logout works; no separate Logout entry on sidebar.
- [ ] Analytics From/To filters update all three metrics, revenue chart and package performance (test an empty period too).
- [ ] Delete an unused test package; deleting a referenced package must be blocked without modifying its bookings or payments.
- [ ] New booking has exactly four numbered steps; Next/Back preserve choices, including add-ons. Test a laptop and a phone viewport.
- [ ] Payment requires the full outstanding balance; a partial or duplicate submission is rejected. Old partial payments remain as history.
- [ ] Complete a session directly after Taking Pictures; no editing or digital-delivery stage is required.
- [ ] Open and close QR scanner in Queue; verify camera stops after closing, leaving the page or scanning a code.
- [ ] Check notification date/time against Philippine local time.
- [ ] Confirm opening animation on refresh and 7-second slideshow after it finishes.

Database schema is retained for existing installations. Legacy inactive packages, old payment records and photo workflow fields remain in storage for history. Old package flyers with obsolete offers are not used in the live package catalog; source images remain in the project. Update any separately uploaded studio marketing assets if they advertise outdated offers. No seed/reset operation is required for an existing database.

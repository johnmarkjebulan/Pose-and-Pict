# V6 Feedback Reply Profiles

Base: Pose-and-Pics-Cinematic-V6-Feedback-Updated.zip.

All roles share FeedbackCard. Client photos remain visible. Reply author name and current role come from the existing `replied_by` account, and reply date/time comes from `replied_at` (Philippine time). The reply photo is loaded from the existing private profile picture storage using a feedback-scoped authenticated endpoint. A client can request the responder photo only for their own feedback. Directory access permissions are unchanged. Unknown/deleted legacy responders display the Studio Reply fallback; missing timestamps display Date unavailable. No new table, column, migration, dependency or database reset.

## Local setup
Extract into a new folder. Copy the existing working `backend/.env` and `backend/uploads/` to the new project, including profile pictures, receipts and the official studio payment QR. Start XAMPP MySQL and stop old servers. Run `npm ci` at project root, then `npm run dev:backend` and `npm run dev:frontend` in separate terminals. Use the Vite URL.

## Verification
- 45/45 backend regression tests passed, including authenticated HTTP tests using mocked account/feedback lookups and a mocked profile store for the new scoped endpoint.
- 137 JS/JSX/MJS source files, 3 CSS files and 350 relative imports checked by static validator, zero errors.
- Vite production build attempted; missing Linux-native Rolldown dependency in this environment. Run `npm run build` locally after npm ci. No live MySQL or real browser test completed.
- Local acceptance: upload own pictures as client/admin/staff. Submit feedback as client; reply as admin and as staff on separate feedback entries. Verify author name, role, actual photo, timestamp, and client picture in all three role views. Remove a photo and refresh; verify fallback. Verify clients cannot fetch another client's reply photo or browse arbitrary account photos. Existing replies without author IDs must retain generic Studio Reply. Existing records remain unchanged.

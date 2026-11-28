# V6 Profile Update

Base: V6 Staff Cleanup. Existing Settings picture storage is reused; no schema change, dependency change or database reset.

- Every logged-in role has one top-bar photo and role badge linked to Settings. Upload, replacement and removal update the badge immediately.
- Actual profile pictures are displayed in Admin Clients (list and detail), Staff Accounts, Appointments, Queue, Payments, staff client directory, assigned appointments and assigned-session dashboard; staff assignment also previews the selected staff picture.
- Images are lazy-loaded from authenticated read-only endpoints, not public URLs. Admin can read account portraits; Staff can read Client and Staff portraits; Client can read only their own. Only the account owner can upload, replace or remove their portrait. Missing images fall back to an initial or profile icon.
- Keep backend/uploads/profile-pictures, payment receipts and official studio QR from the working installation; no private uploads or .env included in the distribution.

## Verification
- 41/41 backend tests passed (includes HTTP tests with temporary storage and mocked account lookup, authorization, upload and removal).
- 134 JS/JSX/MJS files and 3 CSS files parsed; 342 relative import references checked.
- Vite build attempted but missing Linux-native Rolldown binding. Actual browser, camera and MySQL integration are not verified.

## Local checks
Copy private backend/.env and backend/uploads from working installation. Run npm ci, npm run test:backend, npm run build. Start MySQL, npm run dev:backend, npm run dev:frontend in separate terminals.
Login as each role, open Settings, upload a photo, verify top-bar update immediately, refresh and sign in again. Change/remove, verify fallback. Open Admin Clients and Staff Accounts to verify photos match account; verify appointments, queue and staff assigned sessions. Reload other account sessions after picture changes.

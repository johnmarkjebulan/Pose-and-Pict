# V6 Feedback Update
Base: Pose-and-Pics-Cinematic-V6-Profile-Updated.zip.

- Admin and Staff use the same feedback page; Client history now uses the shared FeedbackCard too.
- Existing authenticated PersonAvatar retrieves the submitter's actual uploaded portrait. No stock photographs or cross-role permission changes. Default icon if no photo is available.
- Handles both createdAt and created_at; formats timestamps in Asia/Manila. Missing/unparseable dates show Date unavailable, never a fabricated date.
- Studio Reply has a camera icon, warm charcoal/terracotta background and subtle borders. Existing ratings, comments and reply permissions remain unchanged.
- No database changes or new dependencies.

Verification: 43/43 Node regression tests passed (including timestamp and source-contract tests); 138 JS/JSX/MJS/CJS files parsed without syntax errors. Production build attempted but blocked by missing native Rolldown binding in the test environment. Live MySQL, camera and browser visual checks remain pending.

Local setup: stop old servers; extract to a separate folder, copy private backend/.env and backend/uploads from the previous working version (including private profile pictures and receipts); start XAMPP MySQL; npm ci; npm run dev:backend and npm run dev:frontend in separate terminals. Use the Vite URL. Run npm run test:backend and npm run build for verification. Check feedback with and without a profile photo, all three roles, correct PHT dates, replies, and mobile layout.

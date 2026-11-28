# V6 Staff Cleanup
Based on V6 Final Cleanup. Removed the general tracking/client search on Staff My Assigned Sessions and the equivalent search in its linked Client Directory, including their query states. The My assigned sessions only checkbox, refresh behavior, appointment table, client records, queue, QR scanner and manual check-in lookup remain intact. No database or backend changes.

Verification: 39/39 backend regression tests passed. JavaScript/JSX syntax checked. Full frontend production build and live browser/database/camera tests were not run for this small UI-only revision. Run `npm run build` and test locally before deployment.

Extract separately, copy private `backend/.env` and `backend/uploads/` from your working version, start MySQL, run `npm ci`, then run `npm run dev:backend` and `npm run dev:frontend` in separate terminals.

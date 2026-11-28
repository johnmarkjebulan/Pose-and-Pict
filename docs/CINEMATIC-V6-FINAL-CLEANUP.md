# V6 Final Cleanup

Based on V6 Admin Cleanup. Removed client payment-history search input and its query state/filter, retained status filtering and receipt viewing. Removed whole-day block creation button from Admin Booking Calendar; existing blocked dates can still be reopened, preventing stranded schedules. Existing per-slot controls, backend endpoints, data and permissions remain unchanged.

Verification: 39/39 backend tests passed; TypeScript parser checked 132 JS/JSX/MJS files; 3 CSS files parsed; 324 relative import references checked. Full Vite build failed with executable permission denied in this environment. Local browser and live database tests remain required.

Extract separately, copy private backend/.env and backend/uploads from the working version, start XAMPP MySQL, run npm ci, then npm run dev:backend and npm run dev:frontend in separate terminals. Run npm run test:backend and npm run build locally.

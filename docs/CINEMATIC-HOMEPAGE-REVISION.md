# Pose & Pics — Cinematic homepage revision

## Changes
- Public landing only: Home → How It Works → Packages → About, looping every 10 seconds when idle.
- Horizontal touch swipe, mouse drag and keyboard arrows; top navigation selects a slide. No progress bar, slide number, arrows or pause button on the page.
- Rotation temporarily holds during user interaction, catalog reading, footer reading, hidden tabs, and reduced-motion preference.
- Each slide has its own React component. Existing local studio photographs are reused. No external image dependencies or generated imagery were added.
- How It Works follows the existing client booking wizard, payment verification, QR check-in and photo release.
- All active database packages are shown in one scrollable Packages slide, plus all five original package reference cards. Other original media (backdrops, add-ons, samples, promotional materials) are accessible in an expandable section. Reference images are not a substitute for current database prices.
- Contact is in the footer only. Settings are loaded from the existing API, with original contact details as fallback.
- Existing login/registration/dashboard and booking routes are retained. Existing backend, database scripts and uploaded studio QR are unchanged.

## Updating an existing local installation (recommended)
1. Back up your current project and database. Stop the frontend dev server.
2. Extract the revised archive in a separate folder. Copy **only the `frontend/src` files** listed below into the matching paths in your current project (or copy the `slides` directory as a whole):
   - `components/layout/PublicLayout.jsx`
   - `pages/public/Landing.jsx`
   - `pages/public/cinematic.css`
   - `pages/public/slides/` (four JSX files)
3. Leave the existing `backend/.env`, uploaded files, backend changes and XAMPP database in place.
4. Start the existing backend and frontend as usual; run `npm run build` from the project root to verify the production build.

## Running the extracted project as a separate copy
- The archive intentionally excludes `.env`, `node_modules` and compiled output. Keep the existing private `backend/.env` and copy it locally into the new folder; never commit it. Do not start two backends against a live database simultaneously.
- Run `npm ci` from the root on Windows to install the dependencies, then `npm run dev:backend` and `npm run dev:frontend` in separate terminals. Ensure the original XAMPP MySQL service is running if using MySQL.
- `npm run test:backend` and `npm run build` verify the backend tests and frontend build.

## Verification performed
- Existing backend suite: 23 of 23 passed.
- All six changed JSX modules passed TypeScript JSX transpilation/syntax checks.
- All referenced original image paths exist. Original project files were byte-for-byte preserved except the two deliberately replaced frontend JSX files (and intentionally omitted environment/dependency/build files).
- Full Vite production build could not be completed in the Linux review environment: archive dependencies contain Windows-specific native bindings. Run the build on Windows after installation. Database-backed browser flows, physical touch swipe and live deployment have not been verified here.

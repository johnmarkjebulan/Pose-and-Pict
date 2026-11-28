# Pose & Pics — Cinematic V4 Final

This revision builds on Pose-and-Pics-Cinematic-V2-Complete.zip. It supersedes the older V2 animation and About-photo notes.

## Homepage timing
- 0–1.5 seconds: black screen with the POSE & PICS wordmark revealing from blur.
- 1.5–2 seconds: single muted camera flash and black overlay fades out.
- 2–3 seconds: original hero photo zooms out smoothly.
- 2.5–4 seconds: staggered navigation, headline, description and booking actions.
- 4 seconds: entrance ends and the 7-second rotation timer starts. The first Home view advances to How It Works around 11 seconds after the intro begins, if the visitor is not interacting.
- The intro plays on every fresh homepage load or refresh, with reduced-motion accessibility respected. Intro styles persist until the first slide changes, avoiding a second animation on completion.
- Rotation is Home → How It Works → Packages → About → Home. Existing swipe, desktop drag, keyboard, navigation, and automatic interaction pauses are preserved; no visible pause or progress controls.
- About: portrait column is sized to the original image ratio, edge-to-edge without the previous internal padding or dark bars. Mobile uses the full-width original portrait ratio.
- Existing wording, photos, client guide, package data loading, and shared portal/auth theme are retained.

## Windows setup
1. Extract to a new folder. Keep your previous working project and database.
2. Copy your existing private backend/.env to the corresponding backend folder. Keep your existing backend/uploads data (including private proofs and studio QR) when moving to the new folder. Do not publish these private files.
3. Stop old backend/frontend processes from their original terminals. Start XAMPP MySQL.
4. From the new project root, run `npm ci`.
5. Run `npm run dev:backend` and `npm run dev:frontend` in separate terminals. Open the exact URL Vite prints.
6. Run `npm run build` in another terminal. Check homepage refresh, 4-second intro, automatic slide change after another 7 seconds, touch swipe, and About portrait on desktop/mobile. Confirm the existing Admin, Staff and Client functions with the working database.

Do not reset the database or run forced audit upgrades for this UI change.

## Verification and limitations
- Existing backend tests: 23/23 passed.
- All 54 frontend JS/JSX files and all 3 CSS files parsed successfully. Static source checks for intro, autoplay and image framing passed.
- Full Vite build could not run in this environment because the supplied dependency tree lacks Linux-native Rolldown bindings. Browser testing was blocked by the environment; visual behavior and exact runtime timing must be checked on Windows.
- Original backend, database scripts, images, dependency lockfile and shared dashboard/auth theme are unchanged. No private .env, node_modules, database dump, or local unpublished changes are included.

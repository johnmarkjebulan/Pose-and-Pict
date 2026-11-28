# Pose & Pics — Cinematic V2

Base: Pose-and-Pics-Dolby-Homepage-Revised.zip (the last supplied homepage revision). The backend, database scripts, image assets, and package lock are byte-for-byte unchanged. This archive does not merge later local-only changes made on your computer. No credentials or database export are included.

## Changes
- Automatic slide rotation: 7 seconds after opening animation, then Home > How It Works > Packages > About > Home. Swipe, mouse drag, keyboard and top navigation remain supported. Rotation pauses while the customer interacts, reads the footer, opens mobile navigation, focuses interactive elements, or enables reduced motion. No visible pause, dots, arrows or progress bar.
- Logo reveal, subtle flash, background zoom, staggered text, slide and hover animations. Opening animation runs once per browser session; reduced motion respected.
- Login label, same original images, client guide and dynamic packages retained. About portrait uses centered contain framing, preserving the full subject rather than cutting off the body.
- Shared dark charcoal and muted terracotta appearance for admin, client, staff, login and registration. Tables, buttons, forms, charts, sidebars and headers use consistent colors. Small semantic status colors are retained to distinguish warnings, errors and success. QR codes retain a white quiet zone.

## Local setup (Windows)
1. Extract in a new folder; retain your original project and XAMPP database.
2. Copy your working private backend/.env and backend/uploads from the previous project to the corresponding paths here. Do not publish credentials or private uploads. This revision retains the previous ZIP's MySQL setup, not any unpublished PostgreSQL edits.
3. Run `npm ci` in the project root.
4. Stop the old backend and frontend from their own terminals with Ctrl+C. Start XAMPP MySQL.
5. Run `npm run dev:backend` in terminal 1 and `npm run dev:frontend` in terminal 2. Open the URL Vite prints.
6. Run `npm run build` in a separate terminal. Verify all three role dashboards, booking, payment proof, QR scanner, gallery release, 7-second autoplay, touch swipe and desktop drag. Do not run database reset or schema-alter commands for this UI revision.

## Verification in packaging environment
- Backend test suite: 23/23 passed.
- All 54 frontend JS/JSX files parsed without syntax errors using TypeScript parser.
- Revised CSS parsed; backend files, public assets and package lock verified unchanged.
- Full Vite build and live browser/database flow not verified: supplied dependencies contain Windows-native bindings unavailable on Linux. Run the above Windows checks before deployment.

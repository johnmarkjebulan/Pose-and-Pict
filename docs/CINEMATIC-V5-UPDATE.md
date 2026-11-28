# Cinematic V5 — simplified studio workflows

- Admin Settings includes My Profile and Logout. Analytics uses a From/To date range with three core metrics, a revenue trend, and package performance.
- Package activation/deactivation controls removed; deletion is permanent only when no booking history references the package. Existing historical bookings are protected.
- New bookings require full payment; photo editing/digital delivery tracking is removed from active workflows. Historical database records and compatibility fields are retained.
- Notifications show the date and time in Asia/Manila.
- Admin Queue contains the compact QR scanner. Staff Dashboard contains a small QR shortcut beside the notification bell, opening a camera dialog. Closing the dialog releases camera resources. Manual tracking-number lookup remains available. The staff queue does not duplicate the scanner.
- Client booking uses four steps: Package, Schedule, Session Details, Review & Full Payment. Confirmation is shown after submission. Client session status is simplified.
- The V4 cinematic intro, slideshow, studio photographs, and unified palette are retained.

## Existing installation
Back up the current database and private uploads. Copy the existing backend/.env and private backend/uploads into the extracted project; no credentials or existing client records are bundled. Run npm ci from the root, then npm run dev:backend and npm run dev:frontend in separate terminals. Do not reinitialize the live database. Stop the previous instance first to avoid port conflicts.

## Verification
24 backend regression tests passed; 56 frontend JS/JSX files and 3 CSS files passed syntax checks. Source-level checks for the four-second intro, seven-second autoplay and About framing passed. Full Vite build and live browser/camera/database integration could not be verified in the Linux testing environment because the available dependency tree lacks compatible native binaries. Run npm run build and test the full booking, payment verification, QR dialog open/close, and queue flow on the target machine. Camera access requires localhost or HTTPS and browser permission.

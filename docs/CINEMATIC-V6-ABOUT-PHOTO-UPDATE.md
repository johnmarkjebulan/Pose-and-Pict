# V6 About photo update

Base: V6 Feedback Reply Profiles.

The About slide now uses the supplied original graduation portrait for both the foreground image and the blurred full-width background. The 65/35 desktop layout, mobile aspect ratio, centered contain framing and other homepage effects are unchanged. The previous portrait remains available for other studio uses. No backend or database changes; no system-wide fade animations added.

Verification: ZIP integrity, original image byte equality and both image references checked. All other original archive entries preserved byte-for-byte. Live browser appearance and production build not tested for this photo-only revision.

Local setup: Copy your working backend/.env and backend/uploads/ into the newly extracted project. Start MySQL, stop the old servers, run npm ci, then npm run dev:backend and npm run dev:frontend in separate terminals.

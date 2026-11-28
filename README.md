# Pose and Pics Photography Studio Management System

Organized source-code project for **Owner/Admin**, **Staff**, and **Client/Public** workflows. Frontend: React/Vite. Backend: Node.js/Express/Sequelize. Local database: **XAMPP MySQL/MariaDB**.

## Start here (Windows + XAMPP)

1. Start **MySQL** in XAMPP Control Panel. Start Apache only if you want phpMyAdmin.
2. Open this folder in VS Code. **Keep the existing MySQL database; do not import new SQL into an active database.** Back it up first.
3. For an existing installation, copy your **original** `backend/.env` into this project's `backend/` folder. For a fresh installation, copy `backend/.env.example` to `backend/.env` and set a long, **private** `JWT_SECRET` (at least 32 characters), e.g. generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. Run `npm install --include=dev` in the **project root**.
5. Check `npm run db:check --workspace=backend`. For a *new* database only, run `npm run db:init --workspace=backend` (never use this as a substitute for migrations on an established database).
6. Use **two terminals** at the project root: `npm run dev:backend` and `npm run dev:frontend`.
7. Open the Wi-Fi URL printed by Vite, or `http://127.0.0.1:5173/` when no Wi-Fi is present. The API uses port `5000` through the Vite `/api` proxy.

**Optional:** Run `START-POSE-AND-PICS.cmd` on Windows for checks and two terminal windows. For troubleshooting, see [docs/SETUP-XAMPP.md](docs/SETUP-XAMPP.md).

## Navigation

- [Folder structure and responsibilities](docs/FOLDER_STRUCTURE.md)
- [XAMPP setup and existing data](docs/SETUP-XAMPP.md)
- [Functional test checklist](docs/TEST_CHECKLIST.md)
- API routes are grouped under `backend/src/routes/{identity,bookings,billing,studio,engagement,insights}`. **Endpoint URLs are unchanged**.
- React pages are organized by user role in `frontend/src/pages/{admin,staff,client,public}`.

## Security and privacy

- **No Brevo dependency** is needed. Account registration doesn't verify email ownership.
- This clean source ZIP deliberately excludes `.env` secrets, `node_modules/`, build caches, and private payment-proof uploads. Copy your private `.env` and `backend/uploads` from your **own** trusted backup if needed.
- `database/create_database.sql` creates the database only. It does **not** contain your MySQL records.
- Keep MySQL and private uploads inaccessible from the public internet.
- Frontend camera-based QR scanning from a phone may require HTTPS; ordinary LAN HTTP is usually insufficient for browser camera permissions.

## Verification

Run `npm run test:backend` for logic regressions and `npm run build` for the frontend. `npm run smoke:live` checks the running server, but it cannot replace manual booking, QR, feedback and payment checks against your local MySQL.

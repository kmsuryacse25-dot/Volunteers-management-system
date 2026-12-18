<<<<<<< HEAD
# VolunteerHub: Smart Volunteer Management System for NGOs

React + Tailwind frontend, Node/Express API, relational SQL database, JWT auth, AI-based volunteer allocation.

## Run it (two terminals, needs Node 18+)

```bash
# 1. API
cd server
cp .env.example .env        # set JWT_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD (your own Super Admin login)
npm install
npm run seed                # creates your Super Admin + demo data (re-running wipes the database)
                            # for a clean start with ONLY your Super Admin: set SEED_DEMO=false in .env first
npm run dev                 # http://localhost:4000

# 2. Web app
cd client
npm install
npm run dev                 # http://localhost:5173  (proxies /api and /uploads to :4000)
```

## Logins

- **Super Admin:** the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you put in `server/.env`. There is no default password, and no page lets anyone register as Super Admin.
- **Demo accounts (only if `SEED_DEMO` is not `false`):** `ngo1@demo.com` / `Ngo@12345` (ngo2 to ngo4 also approved; ngo5 pending, ngo6 rejected, ngo7 needs documents) and `volunteer@demo.com` / `Volunteer@123`. These passwords are public, so for anything real run with `SEED_DEMO=false`.
- Anyone can still self-register as a volunteer or NGO from the login page. NGOs stay locked until you approve them.
- You can sign in with the unique ID (`VOL-...`, `NGO-...`, `ADM-...`) instead of the email.

## What is where

- `server/src/lib/db.js`: schema for all 15 entities (users, volunteers, ngos, ngo_documents, ngo_verification_history, events, event_roles, volunteer_skills, event_registrations, volunteer_allocations, attendance, notifications, certificates, feedback, admin_activity_logs) with keys, foreign keys, CHECK constraints and unique indexes.
- `server/src/lib/ai.js`: skill matching. Score = weighted skills, interests, experience, availability and distance. Greedy best-score assignment respects role capacity and skips overlapping events. Every match carries a plain-language reason. If `ANTHROPIC_API_KEY` is set, Claude rewrites the reasons; otherwise the built-in explanation is used.
- `server/src/routes/*`: auth, volunteers, NGOs, events (registration, waitlist, QR attendance, AI allocation), admin (verification, users, logs, reports), notifications and feedback.
- `client/src/pages/*`: landing, auth, and the volunteer, NGO and admin areas. Shared pieces are in `client/src/components`.

## Feature checklist

- Role-based access (server middleware and client route guards), hashed passwords (scrypt), login with email or ID, show/hide password, forgot and reset password, rate-limited auth endpoints, input validation on every form.
- NGO verification: pending, approved, rejected, more-documents, suspended and reactivated states, remarks, history with timestamps, in-app preview and download of documents. The Super Admin can also suspend, reactivate or permanently remove any NGO or volunteer (clicking a volunteer's name opens everything they entered). Unverified NGOs cannot publish events.
- Verification documents live in `server/private_uploads` and are served only through an authenticated endpoint to the Super Admin or the owning NGO. Only event banners and NGO logos are public.
- Events with a volunteer cap, the skills needed, deadlines and status. AI plans the roles from the skills and matches each volunteer to a role. Search and filter by name, NGO, category, city, date, skill and distance ("Near me").
- Registrations with duplicate prevention, clash detection, capacity limits and an automatic waiting list that promotes people when a spot opens.
- AI allocation screen: generate matches, see scores and reasons, move or remove people, find more candidates per role, approve to confirm and notify.
- QR attendance (signed, time-limited check-in link), manual attendance, hours tracking, auto-issued certificates (PDF download and a public verify page), ratings both ways, CSV reports, calendar view, live notifications (Server-Sent Events) and email (SMTP, or saved to the `email_outbox` table when SMTP is not set), 24-hour reminders, audit log, dark mode.

## Notes

- **Database:** this build uses SQLite (zero setup) instead of PostgreSQL/MySQL. The schema is plain relational SQL, so it ports directly; the only SQLite-specific parts are `strftime`, `datetime('now')`, `INSERT OR IGNORE` and `AUTOINCREMENT`, which have direct equivalents in Postgres and MySQL.
- **Production:** set a strong `JWT_SECRET`, `NODE_ENV=production` (hides the dev reset link), serve behind HTTPS, and store uploads on object storage.
- **Testing status:** the schema, seed data and AI matching were run and checked against the seeded database. All client files were syntax-checked and bundled to verify imports. The full app (Express routes and React UI in a browser) has not been run end to end yet because package installation was not possible where this was written, so expect to fix small issues on first run.
=======
# Volunteers-management-system
>>>>>>> 8d3c06deeb6410057196ae1e98c737f4102791ac

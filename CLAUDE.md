# Limber — Working Context

Read this first. It says where things stand and where to find the details.

- **Rules** (roles, access, testing, stack): `constitution.md` — follow them.
- **Setup and scripts**: `GETTING_STARTED.md`.
- **Feature details**: one file per feature in `specs/features/`. Each file's header says which version it belongs to.
- **Architecture decisions** (why we chose X): "Decisions" at the bottom of this file.

## Current version: v2 (in progress)

## Feature index
| Feature | File | Version | Ticket | Status |
|---|---|---|---|---|
| Sign-in & auth | `specs/features/auth.md` | v1 | — | Shipped |
| Role-gated dashboards | `specs/features/role-gated-ui.md` | v1 | — | Shipped |
| Chat & attachments | `specs/features/chat.md` | v1 | LIM-10 | Shipped |
| UI design system | `specs/features/ui-design.md` | v1 | — | In progress |
| Calendars & appointments | `specs/features/calendar.md` | v1 | — | Not started |
| Plans of care | `specs/features/plans-of-care.md` | v2 | LIM-21, LIM-18 | Shipped |
| Conversation details | `specs/features/conversation-details.md` | v2 | LIM-19 | Shipped |
| Accessibility preferences | `specs/features/accessibility.md` | v2 | LIM-15 | Shipped |
| Admin: invitations & user list | `specs/features/admin.md` | v2 | — | Shipped |
| Onboarding | `specs/features/onboarding.md` | v2 | — | Shipped (accessible mode pending) |
| Admin: reassign physician | `specs/features/admin.md` | v2 | — | Shipped |
| Admin: delete users | `specs/features/admin.md` | v2 | LIM-25 | Shipped |
| Activities & exercise library | `specs/features/activities.md` | v2 | LIM-24 | Shipped |

## Up next
- Calendars (physician + patient views, reschedule request).
- Accessible-mode choice during onboarding, plus admin-set initial preferences.
- Admin navigation: give admins a Settings link.
- Starter exercise set: clinical advisor review/trim of `db/starter-exercises.ts`.

## Working agreements for Claude
- Before building a feature, create or update its file in `specs/features/` with requirements and test cases first (constitution §3).
- After building, update that feature file's "How it works" and "Not built yet" sections, and the Status column above. Don't append session logs here.
- If you change `db/schema.ts`, say so in the feature file and remind the user to run `npm run db:push`.
- When an architecture decision is made or reversed, add a row to "Decisions" below; don't rewrite old rows.

## Decisions
| # | Decision | Why / alternatives |
|---|---|---|
| 1 | Next.js single app on Vercel | Vercel-native deploys; one repo for frontend + API |
| 2 | Neon Postgres + Drizzle | Free tier via Vercel; typed schema in `db/schema.ts` |
| 3 | Auth.js Credentials (username + password), JWT sessions | Credentials requires JWT sessions. Email magic link deferred; `email` made optional/unique and `passwordHash` nullable so it can be added without another migration |
| 4 | Vercel Blob, private store | Keeps media out of Postgres; browser uploads directly because serverless bodies cap at ~4.5 MB |
| 5 | Pusher Channels for live chat | Route Handlers can't hold persistent connections. Ably is an equivalent fallback; UI polls every 4 s if Pusher is unavailable |
| 6 | Messages belong to a Plan of Care, not the patient–physician pair | Keeps history grouped by episode of care; supports reassignment without leaking history |
| 7 | Role profile tables (`patient_profile`, etc.) separate from `user` | Keeps role fields off the Auth.js-owned table. `patient_profile.physician_user_id` = current physician; each POC keeps its own physician for history |
| 8 | Appointments are a minimal table | Sessions happen outside the app; the table only powers calendars (time, status, reschedule flag + note) |
| 9 | No read receipts / unread tracking | Not needed yet |
| 10 | Attachment type/size limits enforced in app code, not the schema | Easier to change; see `lib/attachments-shared.ts` |
| 11 | Multi-row writes use `db.batch` | The neon-http driver has no interactive transactions |
| 12 | v2: Administrators get a UI (invite, list, reassign, delete) and accounts are created by invitation only | Replaces seeded accounts with real account management. Admins still never message |

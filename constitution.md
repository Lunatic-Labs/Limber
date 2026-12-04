# Limber — Constitution

The rules of the project. These change rarely and only on purpose. Anything about *what a feature does* or *how it was built* lives in `specs/features/`; anything about *current status* lives in `CLAUDE.md`.

If a feature spec ever conflicts with this file, this file wins until it is deliberately amended (see "Amending" at the bottom).

## 1. Purpose
Limber closes the gap between physical-therapy patients and their physicians between in-person sessions, through direct communication and (eventually) objective movement tracking, so care can be adjusted on real data rather than self-report alone.

## 2. Users & access rules
- Roles: **Patient**, **Physician**, **Administrator**.
- A patient has exactly one currently-assigned physician; a physician can have many patients.
- Patients never see or interact with other patients.
- Messaging happens only inside a **Plan of Care** (POC), and only between that plan's patient and physician. Anyone else gets a 404, not a 403.
- Administrators manage accounts (invite, reassign, delete) and **never** take part in messaging.
- Accounts are created by invitation only; there is no self-serve signup.
- Target user: anyone who can use a standard messaging app (iMessage, WhatsApp) must be able to use Limber without training.

## 3. Engineering rules
- **Tests first.** Write test cases and edge cases before implementing a feature, and run the full suite (`npm test`) against every new feature, not just the one being added.
- **Pure rules live in `lib/*-shared.ts`** (no database access, unit-tested in `tests/`). Database work lives in the matching non-shared `lib/` file.
- **Check access on the server, every time.** Middleware gating is not enough: layouts and Route Handlers re-check role and plan membership (`lib/chat.ts#getPlanForUser` is the single access check for anything chat-related).
- **Passwords** are bcrypt-hashed and never stored or logged in plaintext. Invite tokens are stored only as hashes.
- **Files never get a public URL.** Blob storage is private; files are served through routes that check plan membership.
- **`db/schema.ts` is the source of truth** for the database. Any schema change must be called out so teammates run `npm run db:push`.
- **Seeded credentials are dev-only** and must never be used with real users.
- **Default technology posture:** where a choice isn't dictated below, prefer common, portable, well-documented, low-ops options over niche or vendor-locked ones.

## 4. Technical stack
| Concern | Choice |
|---|---|
| Hosting | Vercel |
| Source control | GitHub (`Lunatic-Labs/Limber`) |
| Framework | Next.js, single app (frontend + Route Handlers) |
| Database | Neon Postgres via Vercel |
| ORM | Drizzle |
| Auth | Auth.js, Credentials provider (username + password), JWT sessions |
| File storage | Vercel Blob (private) |
| Real-time | Pusher Channels (Ably as fallback); UI must degrade to polling |
| Email | Resend (optional; UI must work without it) |

## 5. Design principles
- Clean, calm, easy to read, modeled on hospital websites: medical blue on white / light gray-blue, dark slate text, Inter, generous spacing.
- Mobile-first. Tap targets 44px or larger. WCAG AA contrast at minimum.
- Navigation lists only sections that exist.
- Every user can adjust accessibility preferences, and new UI must honor them (use theme tokens such as `bg-card`, never hard-coded colors like `bg-white`).

## 6. Non-functional requirements
- **Scale:** small now; long-term goal is thousands of users. Don't make choices that require a rearchitecture to get there.
- **Availability / latency:** no SLA or latency targets yet; reasonable effort is enough.
- **Compliance:** sample data only; HIPAA is not a current requirement, but prefer choices that ease a future compliance pass (encryption, audit logging, granular access control, BAA-ready vendors).
- **Budget:** free tiers for now.

## 7. Guardrails for the future
These are **not** to be built yet, but nothing should be built in a way that blocks them:
- Motion-capture movement assessment (analyzing exercise footage). Capturing and sending footage is already allowed; analyzing it is not in scope.
- A native or cross-platform mobile client — keep the API decoupled from the web frontend.
- Exercise reminders (push, email, OS notifications) and stored recurrence rules. Physicians can already assign activities on specific dates (see `specs/features/activities.md`); nothing reminds the patient yet beyond the in-app badge.
- Private, physician-only notes on a patient — access control must support per-note, per-role visibility.
- Progress / recovery trend graphs — store future motion-capture results as structured, queryable data.
- External integrations (notifications, calendar sync, analytics) without a rewrite.

## 8. Team
2 developers and 1 physician (clinical advisor, not coding). Favor tools a small team can run without a dedicated ops role.

## Amending
Change this file only when a rule itself changes.

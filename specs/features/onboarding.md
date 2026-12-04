# Onboarding

| | |
|---|---|
| Version | v2 |
| Ticket | — |
| Status | Shipped (accessible mode pending) |
| Owner | |
| Code | `src/app/onboarding/[token]/`, `src/app/api/onboarding/[token]/`, `lib/onboarding.ts`, `src/components/onboarding/` |
| Tests | `tests/onboarding.test.ts` |
| Schema changes | uses the `invitation` table (see `admin.md`) |

## Requirements
- A user who receives an invite link from an admin creates an account of the role the admin chose.
- They tie the invited email to their name and a password, and can choose accessible mode.

## How it works
- `/onboarding/[token]` is public (not in the middleware matcher). It looks up the invite by token hash and shows the account form (email read-only, full name, password + confirm), or a message for invalid/revoked, used or expired links. On success it signs the user in and sends them to `/`.
- `POST /api/onboarding/[token]` validates (`lib/onboarding.ts`), atomically claims the invite (single UPDATE on `accepted_at IS NULL`, so replays and double-submits can't create two accounts), then creates the user and role profile in one `db.batch`. If creation fails the invite is released. Patient invites create `patient_profile` with the invite's physician.
- New users get `username = email` (lowercased) and `email_verified = now`.

## Not built yet
- Accessible-mode choice (no column, no form field yet). See the onboarding hook in `accessibility.md`.

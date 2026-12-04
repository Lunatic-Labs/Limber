# Sign-in & auth

| | |
|---|---|
| Version | v1 |
| Ticket | — |
| Status | Shipped |
| Owner | |
| Code | `auth.ts`, `auth.config.ts`, `next-auth.d.ts`, `lib/password.ts`, `src/app/login/`, `src/app/api/auth/[...nextauth]/` |
| Tests | — |
| Schema changes | Auth.js tables (`user`, `account`, `session`, `verification_token`); `user.username`, `user.passwordHash`, `user.role` |

## Requirements
- Users sign in with username + password.
- The session knows the user's role (patient, physician, administrator) and id.
- Passwords are never stored or logged in plaintext.

## How it works
- Auth.js Credentials provider (`auth.ts`): `authorize()` looks up the user by username and verifies the bcrypt hash (`lib/password.ts`). Usernames containing `@` are lowercased, so email sign-in is case-insensitive.
- Credentials forces JWT sessions; `role` and `id` ride on the JWT and are exposed via the `session` callback. `next-auth.d.ts` types `session.user.role` / `session.user.id`.
- `auth.config.ts` is the edge-safe part used by the middleware.
- Auth.js tables follow the standard `@auth/drizzle-adapter` shape, with `role` added to `user`. `email` is optional/unique and `passwordHash` is nullable, leaving room for magic-link or OAuth users later without a migration.
- `src/app/login/page.tsx`: client form calling `signIn("credentials", ...)`.
- `db/seed.ts` creates dev-only accounts `physician1`, `patient1`, `admin1` (password `changeme123`). Real accounts come from invitations (see `onboarding.md`).

## Not built yet
- Email magic-link sign-in (confirmed follow-up).

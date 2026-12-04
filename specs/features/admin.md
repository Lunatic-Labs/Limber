# Administration

| | |
|---|---|
| Version | v2 |
| Ticket | LIM-25 (delete); others untracked |
| Status | Shipped |
| Owner | |
| Code | `src/app/admin/`, `src/components/admin/`, `src/app/api/admin/*`, `lib/admin.ts`, `lib/invitations.ts`, `lib/assignment.ts`, `lib/user-deletion.ts`, `lib/email.ts` |
| Tests | `tests/invitations.test.ts`, `tests/assignment.test.ts`, `tests/user-deletion.test.ts` |
| Schema changes | `invitation` table; `user.deleted_at` (run `npm run db:push`) |

## Requirements
- Admins invite physicians, patients and other admins by email.
- Admins see a list of users (name, email, type).
- Admins can reassign a patient's physician.
- Admins can delete users (LIM-25):
  - A deleted user can no longer sign in.
  - A deleted user's chats are archived so others can still read the history.
  - The admin must confirm before deleting, because it cannot be undone.
- Admins have no messaging.

## How it works
### Invitations
- Admins are routed to `/admin` (middleware, layout gate, and the redirect in `src/app/page.tsx`). The page has an invite form (email + role), outstanding invitations (with revoke), and the user list.
- `invitation` table: email, role, `physician_user_id` (required for patient invites), SHA-256 `token_hash` (raw token never stored), 7-day expiry, accepted/revoked timestamps.
- API: `POST /api/admin/invitations`, `DELETE /api/admin/invitations/[id]`, admin-only and re-checked server-side via `lib/admin.ts`. Re-inviting an email revokes its earlier outstanding invite; an email that already belongs to a user is rejected (409).
- Email: `lib/email.ts` sends via Resend if `RESEND_API_KEY` + `EMAIL_FROM` are set; otherwise the admin UI shows the invite link to copy. Link format: `/onboarding/<token>`.

### Reassigning a physician
- Patient rows in the user table have a physician picker + Save, with a confirmation.
- `PATCH /api/admin/patients/[id]/physician` updates `patient_profile.physician_user_id` and archives the patient's active plans of care in one `db.batch` (same effect as the physician's archive action). The new physician creates a fresh plan.
- Plans keep the physician who created them, so the old physician can still read archived chats and the new one can't. The physician dashboard has a read-only **Former patients** section (`plansForFormerPatients`).

### Deleting users
- See `lib/user-deletion.ts`. Deleted users can't sign in, and their existing sessions end on the next request.

## Not built yet
- Admin navigation shows only "Users": admins can't find Settings, and `/settings` shows no Users link. Fix: add an administrator branch to `navForRole()` (`src/components/nav.ts`) returning Users and Settings, and use it in `src/app/admin/layout.tsx`.
- Setting an invitee's initial accessibility preferences (see `accessibility.md`).

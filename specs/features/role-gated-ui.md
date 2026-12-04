# Role-gated dashboards

| | |
|---|---|
| Version | v1 |
| Ticket | — |
| Status | Shipped |
| Owner | |
| Code | `src/middleware.ts`, `src/app/page.tsx`, `src/app/physician/`, `src/app/patient/`, `src/components/sign-out-button.tsx` |
| Tests | — |
| Schema changes | none |

## Requirements
- Each role lands on its own dashboard and can't open another role's pages.
- Physicians see their patients; patients see their physician and plans of care.

## How it works
- `src/middleware.ts` gates `/physician/*`, `/patient/*` and `/admin/*`: signed-out users go to `/login` (with `callbackUrl`), wrong-role users go to `/`.
- `/` routes by role: signed out → `/login`; physician → `/physician`; patient → `/patient`; administrator → `/admin`.
- Each role's `layout.tsx` re-checks the role server-side (defense in depth beyond middleware).
- Physician dashboard: assigned patients (via `patient_profile.physician_user_id`), plus a read-only **Former patients** section for patients reassigned away (see `admin.md`).
- Patient dashboard: assigned physician and their plans of care (title, status, diagnosis).
- `tsconfig.json` path aliases (`@/db`, `@/auth`, `@/lib/*`) avoid long relative imports.

## Not built yet
- Nothing outstanding specific to this feature.

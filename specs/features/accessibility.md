# Accessibility preferences

| | |
|---|---|
| Version | v2 |
| Ticket | LIM-15 |
| Status | Shipped |
| Owner | |
| Code | `lib/preferences-shared.ts`, `lib/preferences.ts`, `src/app/api/preferences/`, `src/app/settings/`, `src/components/settings/`, `src/app/globals.css` |
| Tests | `tests/preferences-shared.test.ts` |
| Schema changes | `user_preferences` table (run `npm run db:push`) |

## Requirements
- Every user (patient, physician, admin) can set accessibility preferences at `/settings`: text size, contrast, reduced motion, large touch targets, simplified layout, dyslexia-friendly font, bold text, message density, confirm-before-send, announce new messages (screen reader).
- Preferences sync across devices.

## How it works
- `user_preferences`: one row per user; a missing row means defaults. Validation, defaults and cookie logic in `lib/preferences-shared.ts`; DB get/save in `lib/preferences.ts`; `GET/PUT /api/preferences` always acts on the session user's own row.
- Applied as `data-*` attributes on `<html>` from the root layout (from the DB when signed in, the `limber-prefs` cookie when signed out); `globals.css` keys off them. Tailwind colors are CSS variables, so dark/high-contrast just swap variables. Use `bg-card`, not `bg-white`, for panels.
- `/settings` renders `<AccessibilitySettings>` (save-on-change, live preview, rollback on failure) around the reusable `<AccessibilityForm>`. `navForRole()` adds the Settings link.
- Chat honors `announceNewMessages` (aria-live), `confirmBeforeSend` and `messageDensity`.

## Not built yet
- Photo alt-text prompt (needs an alt field on `attachment`).
- **Admin onboarding hook:** the admin invite form should be able to set an invitee's initial preferences, stored on the invitation as `initialPreferences` (validated with `parsePreferences()`). The onboarding page pre-fills `<AccessibilityForm />` with them, and account creation calls `savePreferences(userId, prefs)`. Reuse these pieces rather than re-implementing them. Until then, new users get defaults.
- Route/UI tests (no harness).

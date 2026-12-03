# Activities — Feature Spec

Standalone spec for the "Physician assigns activities to patients" feature. Kept separate from the main docs while those are being revised. Spec first, then tests, then code, one part at a time to keep reviews small.

## Summary
A physician assigns activities (usually PT exercises) to a patient on a specific Plan of Care (POC). The patient sees them on a "My Activities" page as a visual timeline across all of their POCs, can start anything due today, and marks it complete. The physician can see what was completed.

## Decisions (agreed)
| # | Decision |
|---|----------|
| 1 | Exercise library is **per physician** (private). A small starter set is seeded. No shared/global library in v1. |
| 2 | An activity is a **copy** of name/details at assignment time. Editing a library exercise later never changes existing activities. `exercise_id` is optional and kept only for traceability. One-off activities (not from the library) are allowed. |
| 3 | Assign form: pick one or more exercises and one or more dates; creates **one activity row per exercise per date**. No recurrence rule in v1. |
| 4 | Due date is a **date only** (no time), interpreted as the patient's local day. |
| 5 | Stored status is only `assigned` or `completed`. "Due today", "upcoming" and "missed" are **computed** from the date. "Start" opens the detail view (it is not a stored state). Patients may complete early and may undo a completion (while the activity is editable, see Read-only rules). |
| 6 | Physician can see completion status and can edit the activities on their POCs. |
| 7 | Archived POCs' activities remain visible on the patient timeline as history: greyed out, view only. |
| 7b | **Patients can complete missed (past-due) activities.** Physicians cannot edit or delete past-dated activities (they are history). |
| 8 | No chat message is posted when an activity is assigned. |
| 9 | Discomfort/notes columns are in the first schema change; the UI comes later (Part 6). |
| 10 | Notifications v1: an in-app badge/icon only. No toasts, push or email yet. |

## Read-only rules
- **Archived POC:** every activity is read-only for both roles (no edit, delete, complete or undo). Shown greyed out on the patient timeline.
- **Past-dated activities (due date before today, active POC):**
  - Patient: can still **complete and undo** them. An incomplete one is labeled **Missed** (clearly marked, not greyed out).
  - Physician: cannot edit or delete them (they are history). Physician can still see their status.
- **Today or later on an active POC:** physician can edit/delete; patient can complete/undo.

## Roles and access
- **Physician:** create, edit, delete activities only on POCs where they are the plan's physician and the plan is active. Manage their own library only.
- **Patient:** read their own activities across all of their POCs; complete/undo (when not read-only).
- **Administrator:** no UI in v1.
- Access is checked server-side on every route (same pattern as `getPlanForUser`). Non-members get 404.
- Deleted users (LIM-25): activities stay with the POC and are archived with it.

## Data model (draft)

`exercise` (physician's library)
- `id`, `physician_user_id`, `name` (required), `details` (text), `created_at`, `updated_at`
- Unique-ish: no uniqueness on name; duplicates are allowed.

`activity` (an assigned instance)
- `id`, `plan_of_care_id`, `exercise_id` (nullable, `on delete set null`)
- `name` (required, copied), `details` (text, copied/edited)
- `due_date` (date), `assigned_by_user_id`, `created_at`, `updated_at`
- `status` (`assigned` | `completed`), `completed_at` (nullable)
- `discomfort_level` (nullable, 0–10), `patient_note` (nullable) — written in Part 6
- Index on `(plan_of_care_id, due_date)`.

The patient is derived from the POC. Not stored on the activity.

## Status
- [x] Part 1 — schema, validation, tests (`db/schema.ts`, `lib/activities-shared.ts`, `tests/activities-shared.test.ts`). **Run `npm run db:push`** to create `exercise` and `activity`.
- [x] Part 2 — exercise library: `/api/exercises` (+ `[id]`), `/physician/exercises` page (search + category filter, add/edit/delete), an opt-in **Add starter set** button (`POST /api/exercises/starter`, adds only missing ones; shown whenever some starters are missing) instead of auto-seeding at onboarding; `npm run db:seed` still adds them for the test physician. Tests: `tests/starter-exercises.test.ts`, filter tests in `tests/activities-shared.test.ts`. No route/UI tests (no harness).
- [x] Part 3 — assign flow: **Assign activity** button on the plan's Info tab (physician, non-archived) -> `/physician/plans/[id]/activities/new` (`AssignForm`) -> `POST /api/plans/[id]/activities` (single INSERT, all or nothing). Includes a "repeat every N days, K times" date shortcut (`generateDates`, just generates the dates; no recurrence is stored). Server only rejects dates past *everywhere* (`earliestLocalDay`, UTC-12) since the patient's timezone is unknown; the form blocks the physician's own past days. No double-submit guard beyond the disabled button. No route/UI tests (no harness).
- [x] Part 4 — patient timeline: `/patient/activities` (`ActivityTimeline`), `GET /api/activities?tz&from&to`, `POST/DELETE /api/activities/[id]/complete`. "Today" = the patient's browser timezone (sent as `tz`; the page re-checks every minute and reloads when the day changes). Default window is 14 days back / 30 ahead with Show earlier/later (+30 days); max 500 rows. Missed items are not pinned to the top: they sit on their own day, labeled Missed (change from the earlier idea). Today's items get **Start**, others **View**; both open a dialog with details and Mark complete / Undo. Archived-plan items are greyed and view only (API returns 409). No route/UI tests (no harness).
- [x] Part 5 — physician view: `/physician/activities` (Manage Activities: one card per plan with "N of M completed"), `/physician/plans/[id]/activities` (`PlanActivities`: Today and upcoming / Past, status + completion date, edit/delete), `GET /api/plans/[id]/activities?tz`, `PATCH/DELETE /api/activities/[id]?tz`. Edit/delete only for today-or-later on non-archived plans (409 otherwise); "today" is the physician's browser day (`tz`), the same value the page used to show the buttons. Completed activities can be edited (completion kept) or deleted (extra confirm). Info tab got a **View activities** button (hidden for archived plans; reach those via Manage Activities). No route/UI tests (no harness).
- [x] Part 6 — discomfort & notes: the patient's activity dialog has "How did it feel?" (discomfort 0–10, note up to 1000 chars). Sent with **Mark complete** (`POST .../complete` accepts the optional body) or saved on its own with **Save feedback** (`PUT /api/activities/[id]/feedback`, works on incomplete activities too; 409 on archived plans). Undo keeps the feedback. Omitted fields are left unchanged, null/empty clears. The physician's activity list shows "Patient feedback" (discomfort flagged "(high)" at 7+). No new schema (columns from Part 1).
- [x] Part 7 — badge: `GET /api/activities/badge?tz` counts today's incomplete activities on non-archived plans; `useDueActivityCount` feeds a count pill on the patient's "My Activities" nav link and a dot on the mobile menu button (refreshes on navigation, focus, every minute, and right after completing/undoing). No toast, push or email.
- Tests: `validateFeedback` and `formatBadgeCount` are unit tested; routes/UI are not (no harness).

## Parts (each is its own review)

### Part 1 — Schema, validation, tests
- Drizzle tables above; **run `npm run db:push`**.
- Pure logic in `lib/activities-shared.ts` with tests in `tests/activities-shared.test.ts` (written first):
  - input validation (name/details lengths, date format, date list limits);
  - `activityTimelineState(dueDate, status, planStatus, today)` returns `due-today | upcoming | missed | completed | archived`;
  - `canPatientCompleteActivity` (false only when the POC is archived) and `canPhysicianEditActivity` (false when archived or due date is before today).
- Limits (proposed): name 1–120 chars, details ≤ 2000, ≤ 10 exercises × ≤ 31 dates per assignment (max 100 rows per request).

**Acceptance criteria**
- Invalid or empty names, malformed dates and over-limit requests are rejected with clear messages.
- State function is correct on boundaries: due date equals today, day before, day after, completed and archived combos.

**Edge cases**
- Due date today at 23:59 vs 00:01 patient-local; patient timezone differs from server timezone.
- Duplicate dates in one request are de-duplicated.
- Dates in the past are rejected on create.

### Part 2 — Exercise library
- API: `GET/POST /api/exercises`, `PATCH/DELETE /api/exercises/[id]` (physician only, own exercises only).
- UI: physician page to browse, add, edit, delete exercises. Starter set seeded for new physicians (and `db/seed.ts`); see "Starter exercise set" below.

**Acceptance criteria**
- A physician sees only their own exercises; another physician's id returns 404.
- Editing or deleting a library exercise does not change existing activities.
- Patients cannot call these routes (403/404).

**Edge cases:** deleting an exercise used by activities (`exercise_id` becomes null); duplicate names; very long text.

### Part 3 — Assign flow (physician)
- On a POC, an "Assign activity" action: select library exercises and/or add a one-off, select dates, optional per-activity details override.
- `POST /api/plans/[id]/activities` creates all rows in one `db.batch`.

**Acceptance criteria**
- Exercises × dates produces the right number of rows, all-or-nothing.
- Only the plan's physician can assign, only on an active plan; archived plan returns 409.
- Name/details are copied from the library at assignment time.
- Assigning does not post to chat.

**Edge cases:** exercise from another physician's library rejected; patient reassigned/POC archived mid-request; double-submit does not duplicate rows (client disables the button; consider an idempotency check).

### Part 4 — Patient "My Activities" timeline
- New nav item and page (`/patient/activities`).
- Visual timeline across all of the patient's POCs, grouped by day, each item labeled with its POC (e.g. "Knee injury"). Opens scrolled to today.
- Today: items have a **Start** button that opens the detail view (name, details, POC) with **Mark complete** and **Undo**.
- Upcoming: shown, viewable, completable early.
- Past-due and incomplete: labeled **Missed**, still completable (not greyed out). Completed past items show as completed.
- Archived POCs: greyed out, view only.
- `GET /api/activities?from=&to=` (date-range paging) and `POST/DELETE /api/activities/[id]/complete`.

**Acceptance criteria**
- Jane Doe's example: 3 POCs with 2–3 exercises every other day for a week shows as one timeline, correctly marked due/upcoming/completed.
- Patient sees only their own activities; other patients' ids return 404.
- Completing sets `status` and `completed_at`; undo clears them.
- Missed activities can be completed and undone; archived-POC activities expose no action buttons and the API returns 409 for them.
- Keyboard navigable and screen-reader friendly; honors the accessibility preferences from LIM-15.

**Edge cases:** empty state; many days of history (paging); today rolling over to tomorrow while the page is open; completing twice; patient with archived and active POCs; timezone handling.

### Part 5 — Physician activity view
- Per-POC list of activities with status (assigned/completed/missed), grouped by date.
- Edit and delete on editable items; read-only styling otherwise.
- `PATCH/DELETE /api/activities/[id]` (name, details, due date).

**Acceptance criteria**
- Physician sees completion state for their patients' activities.
- The physician can edit/delete activities due today or later on an active POC, including completed ones (with a confirm); past-dated activities are view only, and a due date cannot be moved into the past.
- Former patients' (reassigned) POCs are view only for the old physician.

**Edge cases:** edit/delete racing with a patient completing; deleting a completed activity (confirm prompt).

### Part 6 — Discomfort & notes (nice to have)
- Optional discomfort level (0–10) and free-text note on completion or afterwards; physician can read them.
- No schema change needed (columns exist from Part 1).

### Part 7 — Notifications (in-app badge)
- Badge/icon on the patient's "My Activities" nav item showing the count of activities due today and not completed.
- Computed from the same query as the timeline. No new channels, Pusher user channel, push or email in v1.

**Acceptance criteria:** badge count matches today's incomplete activities; disappears at zero; updates after completing.

## Out of scope (v1)
Recurrence rules, structured sets/reps/duration fields, exercise demo media, shared/global library, time-of-day due times, chat messages on assign, push/email/OS notifications, reminders, progress analytics.

## Testing
Per project philosophy: tests are written before each part, and the **full suite** (`npm test`) runs against every part. Pure-logic tests cover Part 1 thoroughly; route/UI tests are limited by the lack of a route-test harness (pre-existing gap).

## Starter exercise set
Source material collected by the team (body regions + exercise types, typical prescription format "sets x reps, hold time, frequency, pain/effort rating"; reference sites: goldenstateortho.com and oahct.com PT exercise lists). Proposed handling:
- **Curate, don't dump.** Seed ~50–80 common exercises (not the full ~500 list), reviewed by the clinical advisor before seeding. Each has a name and plain-language `details` (how to do it, with a suggested sets/reps/hold left for the physician to fill in per assignment).
- **Body region/category tag (proposed):** add an optional `category` column on `exercise` (confirmed; Neck, Shoulder & scapula, Elbow/wrist/hand, Core & spine, Hip & pelvis, Knee & thigh, Ankle & foot, Balance/gait/functional, Stretching & mobility, Neuro/vestibular/breathing) so the library can be filtered. Copied onto the activity? No; only name/details are copied.
- Dosage stays free text in `details` for v1 (structured sets/reps/hold stays out of scope), but the assign form pre-fills a placeholder like "3 x 10, hold 30 s, 2x/day".
- Seed content lives in a data file (`db/starter-exercises.ts`) so it can be reviewed in a PR separately from code.
- Patient-facing wording only; no medical claims. Sample data only in v1.

## Open questions
- ~~`category` column~~ — **confirmed**: add the optional `category` column on `exercise` in Part 1 (library is filterable by it).
- Starter set: first draft (77 exercises across 10 categories) is in `db/starter-exercises.ts`; the clinical advisor needs to review/trim before it is seeded.
- "Today" for "missed" is each patient's local day, sent from the browser (assumption).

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
| 8 | No chat message is posted when an activity is assigned. |
| 9 | Discomfort/notes columns are in the first schema change; the UI comes later (Part 6). |
| 10 | Notifications v1: an in-app badge/icon only. No toasts, push or email yet. |

## Read-only rules
An activity is **read-only** (no edit, delete, complete, or undo, for either role) when any of these is true:
- its POC is archived;
- its due date is before today (patient's local day).

Read-only activities are shown greyed out on the patient timeline. An incomplete read-only activity is labeled **Missed**; a completed one keeps its completed state.
Items due today or later on an active POC are editable.

> Assumption to confirm: "past" means due date earlier than today. If patients should still be able to complete a missed activity, only the archived-POC rule applies to patients. See Open Questions.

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

## Parts (each is its own review)

### Part 1 — Schema, validation, tests
- Drizzle tables above; **run `npm run db:push`**.
- Pure logic in `lib/activities-shared.ts` with tests in `tests/activities-shared.test.ts` (written first):
  - input validation (name/details lengths, date format, date list limits);
  - `activityTimelineState(dueDate, status, planStatus, today)` returns `due-today | upcoming | missed | completed | archived`;
  - `isActivityReadOnly`, `canEditActivity`, `canCompleteActivity`.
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
- UI: physician page to browse, add, edit, delete exercises. Starter set seeded for new physicians (and `db/seed.ts`).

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
- Past/archived: greyed out, view only; incomplete past items labeled **Missed**.
- `GET /api/activities?from=&to=` (date-range paging) and `POST/DELETE /api/activities/[id]/complete`.

**Acceptance criteria**
- Jane Doe's example: 3 POCs with 2–3 exercises every other day for a week shows as one timeline, correctly marked due/upcoming/completed.
- Patient sees only their own activities; other patients' ids return 404.
- Completing sets `status` and `completed_at`; undo clears them.
- Read-only items expose no action buttons and the API returns 409 for them.
- Keyboard navigable and screen-reader friendly; honors the accessibility preferences from LIM-15.

**Edge cases:** empty state; many days of history (paging); today rolling over to tomorrow while the page is open; completing twice; patient with archived and active POCs; timezone handling.

### Part 5 — Physician activity view
- Per-POC list of activities with status (assigned/completed/missed), grouped by date.
- Edit and delete on editable items; read-only styling otherwise.
- `PATCH/DELETE /api/activities/[id]` (name, details, due date).

**Acceptance criteria**
- Physician sees completion state for their patients' activities.
- Editing a completed activity is allowed only while it is not read-only; the physician cannot move a due date into the past.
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

## Open questions
- Can a patient complete a **missed** (past-due) activity, or is it strictly read-only? (Current assumption: read-only.)
- Should the physician see the patient's timezone-sensitive "today" or a fixed one when judging "missed"? (Assumption: each patient's local day, sent from the browser.)
- Seed starter exercise set contents: to be supplied by the clinical advisor.

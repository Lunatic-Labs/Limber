# Plans of care

| | |
|---|---|
| Version | v2 |
| Ticket | LIM-21, LIM-18 |
| Status | Shipped |
| Owner | |
| Code | `lib/plans-shared.ts`, `src/app/physician/plans/new/`, `src/app/api/plans/`, `src/app/api/plans/[id]/archive/`, `src/components/chat/archive-plan-button.tsx`, `src/components/chat/plan-edit-form.tsx` |
| Tests | `tests/plans-shared.test.ts` |
| Schema changes | `plan_of_care.diagnosis`, `plan_of_care.archivedAt` (run `npm run db:push`) |

## Requirements
- Physicians create a plan of care for one of their patients.
- A plan includes a diagnosis.
- The plan of care is the chat thread: creating it creates the conversation.
- Physicians archive a plan once it is complete.
- Archived plans: messages and files stay viewable, but no new messages can be sent.

## How it works
- A patient can have many plans over time (sequential episodes of care), each with its own status (active / completed / archived) and date range.
- Create: `/physician/plans/new` (`?patient=<id>` preselects) → `POST /api/plans`. Only the physician's own assigned patients are accepted. The physician lands in the new conversation.
- `diagnosis` is nullable in the schema only so old rows need no backfill; the app requires it on create. It shows on both dashboards, the chat header and the Info tab.
- Edit: on the conversation Info tab (see `conversation-details.md`); the plan's physician can edit title, diagnosis, details (`description` column) and start date via `PATCH /api/plans/[id]` (`validatePlanUpdate`, `canEditPlan`). The patient can't be changed. Archived plans can't be edited.
- Archive: `POST /api/plans/[id]/archive`, plan's physician only, one-way. Sets status `archived`, `archivedAt`, and `endDate` if empty. Red button at the bottom of the Info tab, with a confirm prompt.
- Read-only after archive: `POST .../messages` and the attachment upload-token route return 409; GET messages and file downloads still work. The chat shows a notice instead of the composer; an open chat locks on its next failed send.
- Rules (`canSendMessages`, `canArchivePlan`) live in `lib/plans-shared.ts`.

## Not built yet
- Live push of the archive event to an already-open chat.
- The physician's private visit "Notes" scratch-pad (separate idea; UI says "Details" for `description` to avoid confusion).

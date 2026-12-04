# Conversation details

| | |
|---|---|
| Version | v2 |
| Ticket | LIM-19 |
| Status | Shipped |
| Owner | |
| Code | `src/components/chat/conversation-details.tsx`, `src/app/patient/plans/[id]/conversation/`, `src/app/physician/plans/[id]/conversation/`, `lib/media.ts`, `lib/media-shared.ts`, `src/app/api/plans/[id]/media/` |
| Tests | `tests/media-shared.test.ts` |
| Schema changes | none |

## Requirements
- From the chat, open a details screen for the conversation (modeled on iOS Messages contact details) with plan info, shared photos/videos and shared documents.

## How it works
- Tapping the other person's name/avatar (with an ⓘ icon) in the chat header opens `/patient|physician/plans/[id]/conversation?tab=info|media|documents`. Unknown or missing `tab` falls back to Info. This is the only entry point.
- **Info** is the single home for plan details (LIM-21 and LIM-19 merged): title/status, date range, diagnosis, Details text, Care team, an empty Progress placeholder, and, for the plan's physician only, **Edit**, **Assign activity** / **View activities** (see `activities.md`), and the red **Archive plan of care** button. Patients see it read-only.
- Edit mode is URL-driven (`?tab=info&edit=1`, honored only for the plan's physician on a non-archived plan). The header swaps to Cancel/Save; Save submits `plan-edit-form.tsx`, which PATCHes the plan and returns to `?tab=info`.
- **Photos & Videos**: 3-column square grid, video duration badges once metadata loads, full-screen `<dialog>` viewer with swipe/arrow navigation and download.
- **Documents**: list with size, sender, date.
- API: `GET /api/plans/[id]/media?tab=media|documents&before=<cursor>&limit=<n>` (30 default, 60 max), membership checked via `getPlanForUser` (404 otherwise). Cursor is `(createdAt, id)` at millisecond precision. First page is server-rendered; "Load more" fetches the rest. Files still stream through the private attachment route.

## Not built yet
- "Show in chat" jump, sender filter, real thumbnails, stored video duration.
- Progress bar logic.
- Route/UI tests (no harness).

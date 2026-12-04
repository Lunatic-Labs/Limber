# Chat & attachments

| | |
|---|---|
| Version | v1 |
| Ticket | LIM-10 (attachments) |
| Status | Shipped |
| Owner | |
| Code | `src/components/chat/`, `lib/chat.ts`, `lib/chat-shared.ts`, `lib/attachments-shared.ts`, `lib/pusher.ts`, `src/app/api/plans/[id]/messages`, `src/app/api/plans/[id]/attachments`, `src/app/api/pusher/auth` |
| Tests | `tests/attachments-shared.test.ts` |
| Schema changes | none beyond the original `message` / `attachment` tables |

## Requirements
- Patient and physician exchange text, photos, videos and documents within a plan of care.
- Patients can capture photos/videos directly from the phone camera.
- History persists.

## How it works
- One conversation per plan of care. Same UI for both roles: `chat-view.tsx` (client) + `chat-screen.tsx` (server wrapper that checks access and loads history). Routes: `/patient/plans/[id]`, `/physician/plans/[id]`.
- Style: iMessage-like but gray (own messages mid-gray, other party light gray), `rounded-lg`, a small "tail" on the last bubble in a group.
- API: `GET/POST /api/plans/[id]/messages` (`?after=<ISO>` for catch-up). Access is checked by `lib/chat.ts#getPlanForUser`; non-members get 404.
- Realtime: private Pusher channel `private-poc-<planId>`, authorized by `/api/pusher/auth`. If Pusher is missing or fails, the UI polls every 4 s.
- Attachments: up to 5 per message, with or without text. The browser uploads directly to Vercel Blob via a token route (`POST /api/plans/[id]/attachments`); files live under `plans/<planId>/`. `POST .../messages` re-validates each attachment (Vercel Blob host, this plan's prefix, MIME allowlist, size). Limits: photo 10 MB, video 100 MB, document 25 MB; SVG/HTML excluded.
- A second composer button uses `<input capture>` to open the phone camera.
- The Blob store is private. Files are read via `GET /api/plans/[id]/attachments/[attachmentId]`, which checks membership and streams with `get()` (forwards `Range` for video seeking; documents download; all `nosniff`). The DB stores the private Blob URL; clients only see the route path.

## Not built yet
- Older-history paging (only the latest 200 load).
- Cleanup of orphaned blobs (uploaded but never sent).
- Route/UI tests (no harness yet).

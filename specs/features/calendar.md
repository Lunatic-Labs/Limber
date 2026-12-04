# Calendars & appointments

| | |
|---|---|
| Version | v1 |
| Ticket | — |
| Status | Not started |
| Owner | |
| Code | — |
| Tests | — |
| Schema changes | `appointment` table already exists in `db/schema.ts` |

## Requirements
- Physician calendar: view upcoming/scheduled appointments per patient.
- Patient calendar: view upcoming sessions and flag a reschedule request with a note (a flag, not an approval workflow).
- Lightweight: sessions happen outside the app, and physicians don't record structured session data in Limber.

## Test cases
To be written before building.

## How it works
- Only the schema exists: `appointment` holds scheduled time, status, and a reschedule flag + free-text note. No routes or UI yet.

## Not built yet
- Everything above.

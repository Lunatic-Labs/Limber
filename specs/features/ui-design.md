# UI design system

| | |
|---|---|
| Version | v1 |
| Ticket | — |
| Status | In progress |
| Owner | |
| Code | `tailwind.config.ts`, `src/app/globals.css`, `src/components/ui/`, `src/components/app-shell.tsx`, `src/components/nav.ts` |
| Tests | — |
| Schema changes | none |

## Requirements
- Follow the design principles in `constitution.md` §5: calm medical blue, Inter, mobile-first, 44px+ tap targets, WCAG AA.
- Left sidebar when signed in (a drawer on phones), listing only sections that exist.
- Pages: public landing (hero + sign-in, feature cards), login, dashboards, chat.
- Text wordmark "Limber" until a real logo exists.
- Visual restyle only: no change to API, auth or data behavior.

## How it works
- Brand colors are Tailwind tokens (`brand-*`, plus `ink`, `surface`, `card`) backed by CSS variables, so accessibility themes can swap them (see `accessibility.md`).
- Shared primitives in `src/components/ui/`; the signed-in shell is `src/components/app-shell.tsx`; nav items come from `navForRole()` in `src/components/nav.ts`.

## Not built yet
- Real logo.

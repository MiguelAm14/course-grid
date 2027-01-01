# Implementation Plan: Modo invitado

**Branch**: `011-modo-invitado` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/011-modo-invitado/spec.md`

## Summary

A student can use Course Grid without a Google account and keep everything when
they sign in with Google later. There are four parts.

1. **A guest is a normal account without a Google identity.**
   - `User` gains `isGuest` and `lastSeenAt`. `googleId`, `email` and `name`
     become nullable, with a `CHECK` that keeps them required for non-guests.
   - `POST /api/auth/guest` creates the guest and sets the usual `cg_session`
     cookie for 15 days. An in-memory limit allows 30 guests per address per
     hour.
   - Every student feature, including the career of spec 010, works unchanged
     because the data hangs from the same `User` row (FR-001…FR-006).
2. **The session slides.** `GET /api/auth/me`, which the app calls on every load,
   does two things for a guest whose last use is over an hour old: it moves
   `lastSeenAt` forward and it renews the 15-day cookie (FR-009).
3. **Signing in with Google keeps the data.** The Google callback reads the
   guest cookie and runs one transaction (FR-010…FR-014):
   - **New Google account**: the guest row becomes that account, same id and
     same rows.
   - **Existing account**: the guest's data is merged in (set unions, saved
     schedules moved, the account's career and range kept), the guest row is
     deleted, and the app shows «Agregamos lo que hiciste como invitado a tu
     cuenta.».
4. **Guests go away.**
   - `DELETE /api/auth/guest` deletes one at once (FR-016).
   - Guests unused for 15 days are deleted daily: by the refresh workflow in
     production through `POST /api/guests/cleanup`, and by an in-process cron
     locally (FR-017, FR-018).

The frontend adds «Continuar como invitado» on the sign-in screen, the guest
notice, the guest account menu, the leave dialog, the merge toast and a
privacy section, as in the approved mockups (FR-007, FR-008, FR-008a, FR-015,
FR-021).

One schema change (`User`) with its migration. No new runtime dependencies. A
PATCH amendment to the constitution clarifies that guests use an anonymous
session (R9).

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 24 (CI and Render).

**Primary Dependencies**: NestJS 12 (`@nestjs/passport`, `@nestjs/jwt`,
`@nestjs/schedule`), Prisma 7 with `@prisma/adapter-pg`, passport-google-oauth20,
React 19 + Vite 8, react-router. Nothing new is added; the rate limit is a
small in-memory class (R4).

**Storage**: PostgreSQL 17 locally, Neon PostgreSQL 18 in production (free plan).
A guest is about 5 KB, so 1,000 live guests are under 1 % of the plan (SC-006).

**Testing**:
- **Vitest unit tests**:
  - the guest limiter (fake clock);
  - the session renewal rule;
  - the merge rules with a mocked transaction;
  - `ScraperAdminGuard` with a `null` email;
  - the cleanup cutoff;
  - the frontend pieces (`GuestNotice`, guest `TopBar`, `LeaveGuestDialog`,
    the sign-in button, the merge toast).
- **E2E tests (PostgreSQL)**:
  - create, reuse, renew and delete a guest;
  - the `429`;
  - the cleanup endpoint;
  - conversion and merge through `signInWithGoogle` with seeded data in two
    careers;
  - a forced mid-merge failure that rolls back;
  - the `CHECK` constraint.
- **Playwright** against the approved PNGs (memory `guest-mode-ui-mockups`).
- **Manual checks** in [quickstart.md](./quickstart.md).

**Target Platform**: Render web service + static site, Neon, GitHub Actions
(unchanged from DE-01).

**Project Type**: Web application (npm workspaces: backend, frontend, shared).

**Performance Goals**:
- From the sign-in screen to the subjects of a career in under 30 s with the
  server awake (SC-001). That is one `POST /auth/guest`, then the career
  picker of spec 010.
- The merge is a handful of set operations for one student, well under a
  second.

**Constraints**:
- Guests hold no personal data, and the address is never stored (FR-020,
  SC-007).
- Thirty guests from one address in the same minute must succeed (SC-005).
- Conversion and merge are all-or-nothing (FR-013).
- No screen text mentions the 15 days or losing data, except the privacy page
  and the explicit leave dialog (FR-008a).
- The monthly cost stays at zero.

**Scale/Scope**: tens to a few hundred students, plus visitors trying the app.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
| --- | --- | --- |
| I. Strict TypeScript, shared contracts | `AuthUser` changes in `@course-grid/shared`: `isGuest`, and `email`/`name` as `string \| null`. New shared types: `AuthRedirectResult` and `GuestCleanupResponse`. No `''` sentinels (R2). | Pass |
| II. Monorepo boundaries | The backend owns every guest rule: creation, the limit, renewal, merge, deletion and cleanup. The frontend only shows the guest state that `AuthUser.isGuest` reports and calls the endpoints. | Pass |
| III. Scope by spec, YAGNI | Post-MVP phase with a product-owner decision (2026-12-31, option A) and its own spec registered in `specs/README.md` (GU-01). Out of scope and not built: a Google account becoming a guest, several guests per browser, export, other providers. No throttling library and no new service (R4, R8). | Pass |
| IV. Versioned data | One `schema.prisma` change with a versioned migration. It includes a `CHECK` constraint written as manual SQL, which Principle IV allows, with the reason in the migration. `docs/database.md` is updated in the same PR. The catalog is untouched. | Pass |
| V. Verify before closing | Lint, tests and build per affected workspace in every PR; CI green; quickstart checks; Playwright against the mockups for UI tasks. | Pass |
| Technical restrictions: «Google OAuth 2.0 con JWT; no se almacenan contraseñas ni se implementa registro manual» | Guests have no password and no registration. They get an anonymous session with the same JWT. A PATCH amendment (1.1.1) states this explicitly in the same PR as this plan (R9). | Pass (with PATCH) |

**Post-design re-check**: still passing.
- The new endpoints are the ones the requirements need:
  - `POST /api/auth/guest` (FR-002);
  - `DELETE /api/auth/guest` (FR-016);
  - `POST /api/guests/cleanup` (FR-017, production trigger).
- `GET /api/auth/me` and the Google callback change behaviour only for guests.

## Project Structure

### Documentation (this feature)

```text
specs/011-modo-invitado/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R11
├── data-model.md        # User changes, CHECK, transitions, merge rules
├── quickstart.md        # local and production validation
├── contracts/
│   ├── guest-session.md     # AuthUser, POST/DELETE /auth/guest, /auth/me renewal, env
│   ├── google-claim.md      # Google callback: conversion and merge
│   ├── guest-cleanup.md     # cleanup service, endpoint, triggers
│   └── guest-ui.md          # sign-in button, notice, menu, leave dialog, toast, privacy
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
.specify/memory/constitution.md            # 1.1.1: guests use an anonymous session (R9)
.github/workflows/refresh-catalog.yml      # «Delete inactive guests» step before the careers

packages/shared/src/
├── auth.ts               # AuthUser.isGuest, email/name nullable, AuthRedirectResult
├── guests.ts             # GuestCleanupResponse (new)
└── index.ts

apps/backend/
├── .env.example          # GUEST_SESSION_DAYS, GUEST_LIMIT_PER_HOUR, TRUST_PROXY, GUEST_DEBUG_IP
├── prisma/
│   ├── schema.prisma     # User: isGuest, lastSeenAt, nullable googleId/email/name, index
│   └── migrations/…_guest_users/migration.sql   # columns, index, CHECK (manual SQL)
└── src/
    ├── app.setup.ts      # trust proxy from TRUST_PROXY
    ├── auth/
    │   ├── auth.config.ts        # guest settings
    │   ├── auth.controller.ts    # POST/DELETE /auth/guest, /auth/me renewal, ?auth=merged
    │   ├── auth.service.ts       # createGuest, touchGuest, deleteGuest, signInWithGoogle (convert/merge)
    │   ├── guest-limiter.ts      # in-memory 30/address/hour (new)
    │   └── strategies/google.strategy.ts   # passReqToCallback, reads the guest session
    ├── guests/           # new module: GuestCleanupService (+ daily cron), POST /guests/cleanup
    ├── scraper/
    │   ├── scraper.module.ts     # exports ScraperAccessGuard's dependencies for guests/
    │   └── guards/scraper-admin.guard.ts   # null email never matches (test)
    └── app.module.ts     # GuestsModule

apps/frontend/src/
├── auth/
│   ├── AuthProvider.tsx, auth-context.ts   # startGuest(), leaveGuest()
│   └── SessionRoot.tsx                     # ?auth=merged toast
├── components/
│   ├── GuestNotice.tsx/.css               # new
│   ├── LeaveGuestDialog.tsx/.css          # new
│   ├── TopBar.tsx/.css                    # guest menu
│   └── AppLayout.tsx                      # renders GuestNotice
└── pages/
    ├── LoginPage.tsx/.css                 # «Continuar como invitado», 429 alert
    └── PrivacyPage.tsx                    # «Modo invitado» section

docs/
├── auth.md               # guest sessions, claim/merge, cleanup
├── database.md           # User changes
└── deployment.md         # TRUST_PROXY, cleanup step
```

**Structure Decision**: the existing web-application layout. Guest creation,
renewal, leave and the Google claim live in `auth/`, next to the session code
they extend. The cleanup gets its own small `guests/` module because it is
triggered by the refresh key, not by a student session. It reuses
`ScraperAccessGuard` rather than adding a second key.

## Delivery (research R11)

| PR | Content | Depends on |
| --- | --- | --- |
| A · Guest sessions (backend) | Schema and migration, shared contracts, create, renew, leave, limiter, cleanup module and workflow step, admin-guard test, `docs/auth.md` and `docs/database.md`. Also the minimal frontend type fixes for nullable `email`/`name`, so the frontend still builds. | — |
| B · Keep data with Google (backend) | `passReqToCallback`, `signInWithGoogle` with conversion and merge in one transaction, `?auth=merged`, e2e tests for every case and the rollback | A |
| C · Guest UI (frontend) | Sign-in button and `429` alert, `GuestNotice`, guest menu, `LeaveGuestDialog`, merge toast, privacy section, Playwright against the PNGs | A, B |
| D · Docs and closure | CLAUDE.md, README, `docs/deployment.md` (`TRUST_PROXY`), the specs/README row, quickstart §4 and §7 | C |

PR A is safe alone: no screen offers guest mode until PR C. PR B changes the
Google callback only when a guest cookie is present.

## Complexity Tracking

No constitution violations. The `CHECK` constraint is manual SQL that Principle
IV explicitly allows. The constitution PATCH clarifies the existing technical
restriction and does not relax it.

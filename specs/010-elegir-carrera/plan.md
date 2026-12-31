# Implementation Plan: Elegir carrera

**Branch**: `010-elegir-carrera` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/010-elegir-carrera/spec.md`

## Summary

Course Grid stops being a one-career app. There are three parts.

1. **Careers come from the portal.** The parser reads the `<select id="plan">` of the
   page it already downloads, so the career list costs no extra request. Every
   successful page read upserts the code and name of each career
   (`AcademicPlan.name`). The catalog lists every known career, ordered by name,
   with or without groups (FR-001…FR-003).
2. **The refresh covers every known career, carefully.**
   - A process-wide **portal pacer** in `PortalClient` sends one portal request at
     a time and keeps 30 s ± 10 s between two of them. This holds whatever the
     trigger: the workflow, the local cron or a forced refresh (FR-006, FR-007).
   - A 403 or 429 answer, or a Cloudflare challenge page, raises the new
     `PORTAL_BLOCKED` error. It is never retried, and it closes the portal for
     the rest of the process's block window (FR-008, FR-009).
   - The local cron walks every known career. So does the GitHub workflow,
     which calls the existing per-plan endpoint once per career and re-reads the
     career list as it goes, so the careers learned in the first read are refreshed in
     the same run. The step summary shows one line per career (FR-004, FR-005,
     FR-010).
3. **Each account has a career.**
   - `User.planId` is a nullable foreign key. A migration fills it for existing
     users following FR-019.
   - `AuthUser` gains `plan`, and `PUT /api/account/plan` changes it.
   - Every student-scoped read and write (progress, preferences, schedule
     generation, saved schedules) uses the account's career on the server.
     Nothing is deleted when the career changes; the rows of other careers are
     only filtered out (FR-011, FR-014, FR-016…FR-018).
   - The frontend adds the «¿Qué carrera estudias?» screen, the «Carrera» section
     and «Cambiar carrera» dialog in the account menu, the career in Inicio, the
     undo toast and the no-groups notice, all as in the approved mockups
     (FR-012…FR-015).

One schema change (`User.planId`) with its migration. No new runtime
dependencies.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 24 (CI and Render).

**Primary Dependencies**: NestJS 12, Prisma 7 with `@prisma/adapter-pg`, Cheerio,
axios, React 19 + Vite 8, react-router. Nothing new is added.

**Storage**: PostgreSQL 17 locally, Neon PostgreSQL 18 in production (free plan).
Measured 2026-12-31: 9 MB with 2 careers. The 11 careers add about 1,180 groups
and 5,160 sessions, so about 15 MB. That is about 3 % even of a 0.5 GB limit,
below the 10 % of SC-007.

**Testing**:
- Vitest unit tests: plan list parsing, the pacer (fake clock and sleep), blocked
  detection, the scheduler loop, plan scoping in each student service, and the
  name formatting in `lib/`.
- E2E tests (PostgreSQL): `PUT /api/account/plan`, plan-scoped progress,
  preferences and saved schedules, refresh with `PORTAL_BLOCKED`, and the
  FR-019 backfill SQL run against seeded users.
- Frontend tests (jsdom): onboarding gate, change dialog and undo, the Inicio
  eyebrow and the no-groups notice.
- Playwright check against the approved PNGs (memory `ui-verification-playwright`).
- The manual checks in [quickstart.md](./quickstart.md).

**Target Platform**: Render web service + static site, Neon, GitHub Actions
(unchanged from DE-01).

**Project Type**: Web application (npm workspaces: backend, frontend, shared).

**Performance Goals**:
- A first-time student picks a career and sees their subjects in under a minute
  (SC-001). The picker is one request (`GET /catalog/plans`).
- A career change reloads the four tabs with `LoadingLine` and the usual
  per-tab requests.

**Constraints**:
- At most one portal request per career every 3 days (70 h TTL), except forced
  refreshes, and never two requests under 20 s apart (SC-003).
- No request after a block in the same refresh (SC-004).
- A full run of 11 careers takes 11 × (30 ± 10 s + fetch), about 6–8 minutes.
  The workflow's `timeout-minutes` rises from 15 to 25.
- Each workflow request waits at most about 40 s on the server's pacer, so no
  single HTTP request becomes long (R4).
- The portal's `robots.txt` disallows bots. The product owner decided to keep
  the volume minimal (spec, «Cuidado con el portal»).
- Monthly cost stays at zero.

**Scale/Scope**: 11 careers, tens to a few hundred students.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
| --- | --- | --- |
| I. Strict TypeScript, shared contracts | New and changed types live in `@course-grid/shared`: `AuthUser.plan`, `AccountPlanRequest`/`AccountPlanResponse`, `ScrapeErrorCode` + `PORTAL_BLOCKED`. `CatalogPlanSummary` keeps its shape and gets a documented order. | Pass |
| II. Monorepo boundaries | The backend owns the career rules: which career each request uses, which rows are hidden, the pacing and the block. The frontend only renders: names get accents and short forms in `lib/plan-names.ts`, which is presentation and does not filter or reorder. | Pass |
| III. Scope by spec, YAGNI | Post-MVP phase with a product-owner decision (2026-12-31) and its own spec, registered in `specs/README.md` (CA-01). Out of scope and not built: guest mode, several careers at once, sharing progress between careers, the full official curriculum. | Pass |
| IV. Versioned data | One `schema.prisma` change (`User.planId`) with a versioned migration that also backfills FR-019, plus a `docs/database.md` update in the same PR. Applied migrations are not edited. The catalog's soft delete is unchanged; careers are never deleted. | Pass |
| V. Verify before closing | Lint, tests and build per affected workspace in every PR; CI green; quickstart checks; Playwright against the mockups for UI tasks. Tasks are marked done only once verified. | Pass |
| Technical restrictions | Same runtime, Prisma 7 pinned, Google OAuth unchanged. | Pass |

**Post-design re-check**: still passing.
- The only new endpoint is `PUT /api/account/plan`, which FR-011 and FR-013 need.
- The workflow keeps calling the existing `POST /api/scraper/refresh` and
  adds no endpoint (R4).
- `GET /progress/subjects` still accepts `plan` for an old cached frontend but
  ignores it (R7). That is compatibility, not new surface.

## Project Structure

### Documentation (this feature)

```text
specs/010-elegir-carrera/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R11
├── data-model.md        # User.planId, AcademicPlan.name, backfill, scoping rules
├── quickstart.md        # local and production validation
├── contracts/
│   ├── account-plan.md      # AuthUser.plan, PUT /api/account/plan
│   ├── catalog-plans.md     # GET /api/catalog/plans (order, names)
│   ├── student-scope.md     # how progress, preferences, schedules, saved use the career
│   ├── scraper-refresh.md   # pacer, PORTAL_BLOCKED, plan list, scheduler loop
│   └── refresh-workflow.md  # GitHub Actions loop over every career
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
.github/workflows/refresh-catalog.yml      # loop over every known career, per-career summary

packages/shared/src/
├── auth.ts               # AuthUser.plan
├── account.ts            # AccountPlanRequest / AccountPlanResponse (new)
├── catalog.ts            # ScrapeErrorCode + 'PORTAL_BLOCKED'
└── index.ts

apps/backend/
├── prisma/
│   ├── schema.prisma     # User.planId → AcademicPlan (nullable, SetNull)
│   └── migrations/2027…_user_plan/migration.sql   # column, FK, index, FR-019 backfill
└── src/
    ├── account/          # new module: PUT /api/account/plan
    ├── auth/             # resolveSession/toAuthUser include the plan code
    ├── common/student-plan.ts   # requirePlan(user) → code, or 409
    ├── catalog/catalog.service.ts         # plans ordered by name
    ├── progress/, preferences/, schedules/, saved-schedules/   # scoped to the career
    └── scraper/
        ├── portal.client.ts          # pacer + blocked detection, no retry on 403/429
        ├── portal-pacer.ts           # one request at a time, 30 s ± 10 s, block window (new)
        ├── horarios-html.parser.ts   # parsePlanOptions(html)
        ├── horarios-scraper.service.ts   # fetchPage → { offerings, plans }
        ├── catalog-persistence.service.ts  # upsertPlanNames
        ├── scraper-refresh.service.ts  # saves the career list on every page read
        ├── scrape-scheduler.service.ts # every known career, stops on PORTAL_BLOCKED
        └── scrape-error.ts           # PORTAL_BLOCKED classification and HTTP 503

apps/frontend/src/
├── lib/plan-names.ts                 # accents, short names (presentation)
├── auth/AuthProvider.tsx, auth-context.ts   # setUserPlan
├── auth/SessionRoot.tsx              # authenticated without a career → ChoosePlanPage
├── pages/ChoosePlanPage.tsx (+ .css) # «¿Qué carrera estudias?»
├── components/PlanOptions.tsx (+ .css)       # radio list shared by both screens
├── components/ChangePlanDialog.tsx (+ .css)  # dialog ≥ 640 px, BottomSheet below
├── components/PlanEmptyNotice.tsx (+ .css)   # «Aún no hay grupos cargados para X.»
├── components/AppLayout.tsx, FolderTabs.tsx  # tabs switched off during onboarding
├── components/TopBar.tsx             # «Carrera» section + «Cambiar carrera»
├── data/StudentDataProvider.tsx      # career from the session, plans list, reload on change
├── lib/plans.ts                      # DEFAULT_PLAN_CODE removed
└── pages/HomePage.tsx, PreferencesPage.tsx, ProgressPage.tsx   # career eyebrow, offer line, notice

docs/web-scraper.md, docs/database.md, docs/auth.md, README.md, CLAUDE.md
```

**Structure Decision**: keep the existing modules. Add one backend module
(`account/`) for the account's career, and keep `auth/` for identity only. The
pacer sits next to `PortalClient` because every portal request goes through it.

## Delivery

Medium PRs, one per slice, in this order. Each one is verified with lint, tests
and build in the affected workspaces.

1. **PR A — every career, carefully (US2, backend + workflow)**:
   - parse and save the career list;
   - the pacer, `PORTAL_BLOCKED` and no retry on a block;
   - the scheduler loop over every known career;
   - the workflow loop with its per-career summary;
   - `docs/web-scraper.md`.

   It can deploy alone: the current frontend keeps working with plan 1.

   After merge, the product owner runs the workflow by hand with `force` and
   checks that the 11 careers load (quickstart §3).
2. **PR B — the account's career (US1 + US3 backend)**:
   - the `User.planId` migration and backfill;
   - `AuthUser.plan` and `PUT /api/account/plan`;
   - plan scoping in progress, preferences, schedules and saved schedules;
   - plans ordered by name;
   - `docs/database.md` and `docs/auth.md`.
3. **PR C — choosing a career (US1 frontend)**:
   - `lib/plan-names.ts`;
   - the onboarding gate and «¿Qué carrera estudias?» screen with the tabs
     switched off;
   - `StudentDataProvider` reading the career from the session;
   - the Inicio eyebrow and offer line;
   - the no-groups notice.

   Built on PR B's branch. PR B is merged only when PR C is ready, and PR C right
   after it, so production never serves a backend that requires a career next
   to a frontend that cannot pick one (R8).
4. **PR D — changing a career (US3 frontend)**:
   - the account menu section;
   - `ChangePlanDialog`;
   - the undo toast;
   - the reload with `LoadingLine`.
5. **PR E — documentation and closure**:
   - README, the CLAUDE.md architecture lines;
   - `specs/README.md` row to Done after the 9-day check (SC-002).

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| Process-wide portal pacer | FR-007 applies to every trigger, and SC-003 forbids two requests under 20 s apart even when the workflow, the local cron and a manual refresh overlap. | Sleeping inside each caller (the workflow, the scheduler) leaves gaps when two callers run at once, and the workflow cannot see the local cron. |
| Block window after `PORTAL_BLOCKED` | The backend can then guarantee SC-004 by itself, even if a caller keeps going after a block. | Trusting every caller to stop works only as long as no caller has a bug, and the workflow is shell code. |
| Workflow re-reads the career list while it runs | The first run in production knows only 2 careers. Re-reading after each refresh loads the other 9 in the same run (US2 scenario 5). | A fixed `SCRAPER_PLANS` list must be edited by hand whenever the portal adds a career (FR-004). |
| `User.planId` as a nullable FK | FR-011: one optional career per account, kept across devices, and FR-019 needs to leave some accounts without one. | Storing the code in `localStorage` breaks «desde cualquier dispositivo» (US1 scenario 3). A free-text code column loses referential integrity. |

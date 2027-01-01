# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Course Grid generates conflict-free student schedules from the ITLALAGUNA academic offering, for any of the portal's 11 careers. npm workspaces monorepo:

- `apps/backend` — NestJS 12 API: portal scraper, catalog, schedule engine, Google OAuth, student data (Prisma 7 + PostgreSQL 17).
- `apps/frontend` — React 19 + Vite 8 SPA (react-router).
- `packages/shared` (`@course-grid/shared`) — API contracts (request/response types) shared by both apps. Consumed from its compiled `dist/`.

The project constitution in [.specify/memory/constitution.md](.specify/memory/constitution.md) overrides other practices. Read it before planning non-trivial changes.

## Commands

Run from the repo root. Node 20.19+/22.12+/24+, Docker for PostgreSQL.

```bash
cp apps/backend/.env.example apps/backend/.env   # PowerShell: Copy-Item
npm install
npm run db:up                                    # start PostgreSQL container
npm run db:migrate --workspace=backend           # prisma migrate dev
npm run dev                                      # build shared, then backend (watch) + frontend (Vite)
```

`packages/shared` must be built before the apps compile or test. The `prebuild`/`pretest`/`prestart*` hooks in each app already run `build:shared` (and `prisma generate` in the backend). If you call `vitest` or `tsc` directly, run `npm run build:shared` first. After changing a shared contract, rebuild it before touching consumers.

Backend (`--workspace=backend`):

```bash
npm test --workspace=backend                       # unit: src/**/*.spec.ts
npm run test:e2e --workspace=backend               # e2e: test/**/*.e2e-spec.ts (needs PostgreSQL + migrations)
npm run lint:check --workspace=backend             # CI uses lint:check; `lint` runs --fix
npm run build --workspace=backend
npm run db:validate|db:format|db:status|db:studio --workspace=backend
```

Frontend (`--workspace=frontend`):

```bash
npm test --workspace=frontend                      # vitest + jsdom: src/**/*.test.{ts,tsx}
npm run lint --workspace=frontend
npm run build --workspace=frontend                 # tsc -b && vite build
```

Single test file or test name (from the workspace directory, after `npm run build:shared`):

```bash
cd apps/backend && npx vitest run src/schedules/schedule-engine.spec.ts
cd apps/backend && npx vitest run --config ./vitest.config.e2e.ts test/schedules.e2e-spec.ts
cd apps/frontend && npx vitest run src/pages/PreferencesPage.test.tsx -t "<test name>"
```

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on PRs to `main`. Backend job: `db:validate`, `db:deploy`, `db:status`, build, `lint:check`, unit, e2e. Frontend job: lint, test, build. The PR template asks for this same verification table. A `Changes` job skips the Backend job when only frontend files changed and the Frontend job when only backend files changed; changes to `packages/shared`, the root `package*.json` or the workflow run both. Skipped jobs still count as passed for the required checks.

`main` is a protected branch, and the rules apply to admins too:

- Changes land only through a PR. Direct pushes, force pushes and deleting the branch are blocked.
- The `Backend` and `Frontend` checks must pass.
- Every review conversation must be resolved.
- No approving review is required.

## Architecture

**Data flow.** The scraper pulls the offering from the portal into PostgreSQL. The catalog API serves it, the schedule engine combines it with the student's stored preferences, and the frontend renders the result. The frontend never touches business rules or the DB. The apps never import each other; they only share types through `@course-grid/shared`.

**Deployment** ([docs/deployment.md](docs/deployment.md)): Render free plan (API web service + static site that rewrites `/api/*` to the API, so the session cookie stays same-site) and Neon PostgreSQL 18. `render.yaml` deploys after CI passes on `main` and runs `prisma migrate deploy` at the end of the API build. In production the in-process cron is off (`SCRAPER_REFRESH_ENABLED=false`, 70 h TTL) and `.github/workflows/refresh-catalog.yml` triggers the refresh daily with `X-Refresh-Key`. Secrets live only in Render, Neon and GitHub.

**Backend modules** (`apps/backend/src`, one Nest module per feature, all registered in `app.module.ts`, global prefix `/api`):

- `scraper/` — One GET per career to `apps3.itlalaguna.edu.mx/horarios/?plan=<code>` (public page, no tokens or cookies). Transport is `portal.client` (GET with retries; 403/429 or a Cloudflare check page becomes `PORTAL_BLOCKED`, never retried, HTTP 503), paced by `portal-pacer` (one request at a time, 30 s ± 10 s after the previous one, and no portal request for 6 h after a block; `SCRAPER_PORTAL_GAP_SECONDS`/`SCRAPER_PORTAL_JITTER_SECONDS`), parsing is `horarios-html.parser` (Cheerio, `#tablaHorarios`, plus `parsePlanOptions` for the career list in `<select id="plan">`, whose names `catalog-persistence.service` saves), and mapping to the DB is `catalog-mapper`, `catalog-persistence.service`. Orchestration lives in `scraper-refresh.service` and `scrape-run.service` (`ScrapeRun` rows track runs and recover stale ones). `scrape-scheduler.service` refreshes hourly against a TTL (`cache-policy.ts`), the stale careers one after another. The status endpoint is guarded by `scraper-admin.guard` (email in `SCRAPER_ADMIN_EMAILS`); refresh uses `scraper-access.guard`, which also accepts the `X-Refresh-Key` header (`SCRAPER_REFRESH_KEY`, ≥ 32 characters) for the GitHub workflow, which refreshes every career listed by `GET /api/catalog/plans`. Details: [docs/web-scraper.md](docs/web-scraper.md).
- `catalog/` — Public reads of plans and offerings.
- `health/` — `GET /api/health` → `{ status: 'ok' }` without touching the database (Render health check, workflow wake-up). `app.setup.ts` (`configureApp`) sets the prefix, cookies, CORS and `Cache-Control: no-store` for `main.ts` and the health e2e test.
- `auth/` — Google OAuth (passport) issues a JWT stored in the `cg_session` cookie, also accepted as `Authorization: Bearer`. `JwtAuthGuard` plus the `@CurrentUser()` decorator scope all student data to the user. Guest mode (spec 011): `POST /auth/guest` creates a `User` with `isGuest` (no Google identity, no personal data) and the same JWT for 15 days, renewed by `GET /auth/me` at most hourly; `DELETE /auth/guest` deletes it at once. `GuestLimiter` caps creations per address in memory. `signInWithGoogle(profile, guestId)` turns the guest into the new Google account or merges it into an existing one in one transaction (`?auth=merged`). Details: [docs/auth.md](docs/auth.md).
- `guests/` — `POST /guests/cleanup` (refresh key or admin) deletes guests unused for `GUEST_SESSION_DAYS`; the daily workflow calls it and a local `@Cron` backs it up. `TRUST_PROXY`/`GUEST_LIMIT_PER_HOUR` are tuned in [docs/deployment.md](docs/deployment.md#guest-mode).
- `account/` — `PUT /account/plan` saves the career of the account (`User.planId`). The session carries it (`AuthUser.plan`, `null` until picked) and `common/student-plan.ts` `requirePlan` gives the code or a 409 «Elige tu carrera primero.». The client never sends the career to the student endpoints: progress, preferences, schedule generation and saved schedules are all scoped to the account's career through `subject.plan.code`. Changing career deletes nothing, so each career keeps its own data; the hour range is per account.
- `progress/` (approved subjects), `preferences/` (selected subjects, excluded professors, and the hour range saved in the account: `PUT /preferences/hours` with `desde`/`hasta`, which replaced the old Mañana/Tarde shift), `saved-schedules/` — per-user CRUD (list, save, rename with `PATCH /saved-schedules/:id`, delete).
- `schedules/` — `schedule-engine.ts` holds pure functions: hour-range and exclusion filtering, the per-request settings of `POST /schedules/generate` (blocked times, maximum free time, dropped subjects, pinned groups), backtracking combination generation with overlap checks, sorting, and the opt-in overlap in the extra hour of a session longer than 1 h (never on by default; the result lists it in `overlaps`). It also counts the options without settings (`totalWithoutFilters`) and, when none are left, which settings remove them (`blockingFilters`). Most of the engine's tests target it. `schedules.service.ts` loads preferences and offerings from Prisma, runs the engine and maps results to shared contracts.
- `common/time.ts` — Minutes-since-midnight helpers and Spanish weekday labels.

**Persistence rules** ([docs/database.md](docs/database.md)):

- Prisma 7 requires the `@prisma/adapter-pg` driver adapter (see `prisma/prisma.service.ts`). The client is generated into `src/generated/prisma/`, which is gitignored and excluded from lint. Stay on Prisma 7; never install `prisma@latest`.
- Every `schema.prisma` change needs a versioned migration and an update to `docs/database.md` in the same change. Don't edit applied migrations.
- The catalog uses soft delete (`CourseOffering.isActive` + `lastSeenAt`). Offerings that vanish from the portal are deactivated, not deleted, so saved schedules can still reference them.
- Times are stored as `startMin`/`endMin` (minutes since midnight). The API exposes Spanish day labels and `HH:MM` strings, while the DB uses an English `Weekday` enum.
- Code identifiers are in English. User-facing and stored values may be Spanish (contract fields like `materia`, `seccion`, `profesor`, `dia` mirror the portal).

**Frontend** (`apps/frontend/src`): `lib/api.ts` `apiFetch` calls `VITE_API_URL` (default `http://localhost:3000/api`) with `credentials: 'include'` for the session cookie. `setUnauthorizedHandler` lets `AuthProvider` react when a 401 arrives during use (the session expired). One page per user story in `pages/`.

- **Routes** (`App.tsx`): `/privacidad` (`PrivacyPage`, the public privacy notice Google requires) sits outside the session and renders its own `<main>`. Everything else hangs from `SessionRoot`. While the session loads it shows «Cargando…» and, after 5 s, a hint that the server is waking up; anonymous visitors see `LoginPage` (and the path they wanted is restored after login); authenticated ones without a career get `OnboardingLayout` > `ChoosePlanPage` (tabs shown switched off, no student data), and the rest `StudentDataProvider` (keyed by `user.plan`, so changing career reloads every tab) > `AppLayout` > the page. Guests (`user.isGuest`) get «Continuar como invitado» on `LoginPage`, `GuestNotice` at the top of the sheet (closable, returns each load), a guest account menu in `TopBar` and `LeaveGuestDialog`; `?auth=merged` shows a toast in `SessionRoot`. Only `PrivacyPage` and the leave dialog may mention deleting; no screen mentions the 15 days. The career is never fixed in the frontend: the account menu has «Cambiar carrera» (`ChangePlanDialog`, modal from 640 px and `BottomSheet` below, with «Deshacer» in a toast). `AppLayout` renders the skip link, `TopBar`, `FolderTabs` (Mi avance, Materias, Horarios, Guardados, with counters) and the sheet. Pages must not render their own `<main>`. While a page waits for its data it renders `components/LoadingLine` with a text naming what loads («Cargando tu avance…»); every new page or async view uses it.
- **State**: `data/StudentDataProvider` (`useStudentData`) holds plan, progress, preferences and saved schedules once for all tabs, with `setProgress/setPreferences/setSaved` for optimistic updates. `theme/ThemeProvider` sets `data-theme` on `<html>` (an inline script in `index.html` sets it before paint). `components/ToastProvider` shows the notices with «Deshacer» (6 s).
- **Styles** ("Escritorio" design system): `styles/tokens.css` (`--cg-*` colours, spacing, type, light and dark by `data-theme`) and `styles/base.css`. Every component and page has its own `.css` with the `cg-` prefix. There is no global stylesheet beyond those two.
- **`lib/`** is pure presentation and never filters, reorders or discards what the API returns: `schedule-view` (bars, key facts, names), `subject-colors`, `flow-steps`, `subject-search`, `run-limited` (at most 4 requests at once), `plan-names` (career names with accents and short forms). Business rules stay in the backend.
- Horarios asks the API for the first 50 combinations and loads all of them on demand («Ver las N»); the option strip only renders the thumbnails near the viewport once there are more than 150.
- Horarios has a settings panel (`OptionsPanel`, docked at 1024 px and up, a `BottomSheet` below). Its settings live only on the page and go to the API after a 300 ms pause; the hour range and excluded professors are saved in the account. The legend's `SubjectMenu` pins a group or excludes a professor. Options with an overlap are marked (`OverlapMark`) and the calendar draws both classes side by side, the lost time hatched and the blocked times as «Apartado» bands.

## Conventions

- **Backend is native ESM** (`"type": "module"`, `nodenext`). Relative imports must end in `.js` even in `.ts` files. Tests use Vitest globals (not Jest).
- **Frontend TS** uses `verbatimModuleSyntax` (use `import type`), `noUnusedLocals`/`noUnusedParameters`.
- Prettier: `singleQuote`, `trailingComma: all`.
- Scope is defined by approved specs in `specs/`. The MVP is US-01…US-06; post-MVP phases need an explicit product-owner decision plus their own spec registered in `specs/README.md` (constitution v1.1.1, Principle III). Don't add credit limits, prerequisite validation or other rules no spec defines. The progress grid is visual only.
- Conventional Commits with scope (`feat(scraper): …`, `fix(frontend): …`, `docs(us-06): …`). Use short branches off `main`.

## Spec-driven workflow

Features are specified with Spec Kit under `specs/NNN-slug/` (`spec.md`, `plan.md`, `tasks.md`). Task IDs `US-NN.M` / `TXXX` are kept across issues, branches, commits and PRs. The active feature directory is set in `.specify/feature.json`. Spec Kit commands are project skills in `.claude/skills/`: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze`, `/speckit-implement`, `/speckit-converge`. Mark tasks complete only once verified (lint, tests, build in the affected workspaces). See [specs/README.md](specs/README.md).

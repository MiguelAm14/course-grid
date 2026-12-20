# Implementation Plan: Despliegue en la nube con plan gratuito

**Branch**: `009-despliegue-nube` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/009-despliegue-nube/spec.md`

## Summary

Course Grid goes online on free tiers:

- the backend runs as a Render **web service**;
- the frontend runs as a Render **static site**;
- the database is **Neon** PostgreSQL.

The static site rewrites `/api/*` to the web service. The browser then sees one
site, so the `SameSite=Lax` session cookie keeps working, even with third-party
cookies blocked (FR-004).

A sleeping free web service runs no in-process cron. A **scheduled GitHub Actions
workflow** therefore checks once a day, wakes the backend and calls `POST /api/scraper/refresh` with a
new **refresh key** (`X-Refresh-Key` header, secret `SCRAPER_REFRESH_KEY`). It does
not use a Google session. The existing cache window, set to 3 days in production
by product-owner decision, decides whether the portal is contacted.

Migrations run with `prisma migrate deploy` at the end of the Render build, so a
failed migration aborts the deploy and the previous version keeps serving.

A gate checks that the ITLaguna portal answers from cloud networks. Since the
amendment of 2026-12-19, when the portal was down for the holidays, the gate
blocks announcing the app and turning on the scheduled refresh, not the code or a
private trial deployment (FR-001). Production starts with a one-time copy of the
local catalog, without student data (FR-001a).

There are no schema changes and no new runtime dependencies.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 24, the CI version. Render's `NODE_VERSION` is pinned to 24.

**Primary Dependencies**: NestJS 12, Prisma 7 with `@prisma/adapter-pg`, React 19 + Vite 8. Nothing new is added.

**Storage**: Neon PostgreSQL 17, free plan:
- 1 GB per project and 100 CU-hours per month;
- the local database is ~9 MB.

The app uses Neon's pooled connection string. `migrate deploy` uses the direct one (R4).

**Testing**:
- Vitest unit tests for the key guard and the health endpoint;
- an e2e test for the refresh endpoint with the key;
- `actionlint`-style review of the workflow;
- the manual checks in [quickstart.md](./quickstart.md).

**Target Platform**:
- Render web service (free, Linux, region Ohio);
- Render static site (free, CDN);
- Neon (AWS us-east-2, Ohio);
- GitHub Actions (ubuntu-latest).

**Project Type**: Web application. npm workspaces monorepo with backend, frontend and shared.

**Performance Goals**:
- awake: each screen answers in under 3 s (SC-002);
- cold start: ready in under 2 min, with a loading state from the first second.

**Constraints**:
- Render free:
  - sleeps after 15 min without traffic;
  - ~1 min to wake;
  - 750 instance-hours per month;
  - no pre-deploy command and no shell on free instances.
- Neon free autosuspends after 5 min.
- The portal must receive at most one offering request per plan every 3 days (SC-004).
- Monthly cost is zero (SC-007).

**Scale/Scope**: students of one study plan (code `1`); tens to a few hundred users.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
| --- | --- | --- |
| I. Strict TypeScript, shared contracts | The refresh contract keeps `ScrapeRunSummary`. The key travels in a header, so no request type changes. `GET /api/health` returns a small object documented in the contract. | Pass |
| II. Monorepo boundaries | Backend: guard, health, cache header. Frontend: API base URL from env, loading hint. Neither imports the other. | Pass |
| III. Scope by spec, YAGNI | A post-MVP phase with a product-owner decision (2026-12-19) and its own spec, registered in `specs/README.md` with this change. Nothing beyond the spec: no keep-alive pinger, no custom domain, no monitoring. | Pass |
| IV. Versioned data | No `schema.prisma` change. Migrations run with `migrate deploy` only; no manual DB edits. `docs/database.md` gets a production section. | Pass |
| V. Verify before closing | Lint, tests and build per workspace. CI stays green. Manual checks follow the quickstart. Tasks are marked done only once verified. | Pass |
| Technical restrictions | Same runtime, Prisma 7 pinned, Google OAuth unchanged. | Pass |

**Post-design re-check**: still passing. The one addition to the API surface is
`GET /api/health`. It is required for the Render health check and for waking the
server before a refresh, so it is not speculative.

## Project Structure

### Documentation (this feature)

```text
specs/009-despliegue-nube/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R10
├── data-model.md        # configuration and secrets (no schema change)
├── quickstart.md        # gate check and production validation
├── contracts/
│   ├── refresh-key.md       # POST /api/scraper/refresh with X-Refresh-Key
│   ├── health.md            # GET /api/health
│   └── refresh-workflow.md  # GitHub Actions workflow inputs, secrets, schedule
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
.github/workflows/
├── ci.yml                       # unchanged
├── portal-probe.yml             # PR 0: throwaway gate probe, removed in PR A
└── refresh-catalog.yml          # PR A: schedule + workflow_dispatch

apps/backend/
├── .env.example                 # + SCRAPER_REFRESH_KEY
└── src/
    ├── main.ts                  # Cache-Control: no-store on /api (R7)
    ├── health/                  # GET /api/health (new module)
    └── scraper/
        ├── scraper.config.ts    # + refreshKey (min 32 chars, else disabled)
        ├── scraper.controller.ts# refresh guarded by ScraperAccessGuard
        └── guards/
            └── scraper-access.guard.ts  # key OR (JWT + admin email)

apps/frontend/
├── .env.example                 # VITE_API_URL=/api for production
└── src/auth/SessionRoot.tsx     # loading hint after a few seconds (R8)

render.yaml                      # PR B: Blueprint (web service + static site + rewrites)
docs/deployment.md               # PR C: deployment guide
docs/web-scraper.md, docs/auth.md, docs/database.md, README.md  # production notes
```

**Structure Decision**: keep the existing apps and add the deployment config at
the repo root as a Render Blueprint (`render.yaml`). Render reads the Blueprint
from `main`, so merges deploy automatically (FR-015).

## Delivery

Small PRs, in this order. Each one is verified with lint, tests and build in the
affected workspaces.

0. **Gate.** A throwaway workflow on a branch requests the portal page from a
   GitHub runner (US cloud network) and checks for `__VIEWSTATE`. It is a strong
   early signal, but not proof for Render's network. The final gate is a real
   refresh from the deployed backend. The first probe (2026-12-19) was
   inconclusive because the portal was down from everywhere. The gate is rerun
   when the portal is back, and it blocks only announcing the app and setting
   `SCRAPER_SCHEDULE_ENABLED=true`. If the portal blocks cloud networks, the
   product owner decides. The fallback is a refresh run from a computer in
   Mexico against the production database.
1. **PR A — refresh key, health, workflow** (backend + CI):
   - `ScraperAccessGuard`;
   - `SCRAPER_REFRESH_KEY` in the config;
   - `GET /api/health`;
   - `Cache-Control: no-store` on API responses;
   - `.github/workflows/refresh-catalog.yml`;
   - unit and e2e tests.
2. **PR B — deployment config** (root + frontend):
   - `render.yaml` with both services, the rewrites and the env var declarations;
   - `VITE_API_URL=/api` at build;
   - the loading hint while the server wakes up.

   After merge, the product owner:
   1. creates the Neon project and the Blueprint;
   2. fills in the secrets;
   3. loads the one-time catalog copy into Neon (quickstart §3a);
   4. adds the URLs to Google Cloud;
   5. once the portal is back, runs the workflow by hand. This is the real gate
      (quickstart §3); only then is the daily schedule turned on.
3. **PR C — documentation**:
   - `docs/deployment.md` (FR-018);
   - production notes in `docs/web-scraper.md`, `docs/auth.md`, `docs/database.md`
     and `README.md`;
   - `CLAUDE.md` architecture line;
   - `specs/README.md` row set to Done after the 9-day check (SC-003).

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| Second way to authorize the refresh (key header) | A scheduled job cannot hold a Google session, which expires after 7 days and needs a browser login (FR-011). | A long-lived admin JWT is still a session: it would give access to the admin's student data and would break on logout (`tokenVersion`). |
| Health endpoint | Render's health check and the workflow's wake-up step need a cheap route that does not touch the database. | `GET /api/catalog/plans` wakes Neon on every probe and fails when the database is suspended or empty. |
| Rewrite proxy through the static site | Same site for the cookie (FR-004) without a paid custom domain. | Two `onrender.com` subdomains are different sites (public suffix), so a `SameSite=Lax` cookie is not sent on API calls. `SameSite=None` is blocked by Safari and incognito windows. A custom domain costs money, which is out of scope. |

# Research: Despliegue en la nube con plan gratuito

Each decision lists what was chosen, why, and what else was considered. The
provider limits were checked on 2026-12-19 against the providers' own
documentation (Render, Neon).

## R1. Gate: does the portal answer from cloud networks?

- **Decision**: check in two steps before publishing anything.
  1. A throwaway workflow on a branch requests
     `https://apps2.itlalaguna.edu.mx/horarios/login.aspx` from a GitHub runner
     and checks for the `__VIEWSTATE` field.
  2. After the backend is deployed, a real refresh from Render
     (quickstart §3).

  If either step fails because the portal refuses the network, the phase stops
  and the product owner decides.
- **Rationale**: every free host runs in US or EU data centers. A request from
  the development sandbox did not reach the portal on 2026-12-19, so this is a
  real risk. The runner probe costs nothing and answers early. Only the Render
  request proves it for the real host.
- **Alternatives**: deploying everything first and finding out at the end was
  rejected, because it wastes the work if the portal blocks the host. A paid
  proxy in Mexico is out of scope.
- **Amendment (2026-12-19)**: the first probe was inconclusive, because the
  portal did not answer from GitHub nor from Mexico (likely a holiday shutdown).
  The product owner approved going on without waiting. If the portal blocks
  cloud networks, the deployment is still useful: a refresh run from a computer
  in Mexico can write to Neon, which accepts connections from anywhere. So the
  gate now blocks only announcing the app and enabling the daily schedule.

## R2. One site for the page and the API

- **Decision**: the Render static site serves the SPA and **rewrites** `/api/*`
  to the web service's public URL. The rules, in order:
  1. `/api/*` → `https://<api>.onrender.com/api/*`;
  2. `/*` → `/index.html` (SPA fallback).

  The frontend is built with `VITE_API_URL=/api`. The Google callback URL points
  at the static site: `https://<web>.onrender.com/api/auth/google/callback`.
  The backend therefore sets the cookie through the rewrite, and the browser
  stores it for the static site.
- **Rationale**: `onrender.com` is on the public suffix list, so two services
  there are different sites. The current `SameSite=Lax` cookie would not be sent
  on the SPA's API calls. A rewrite makes every request first-party, which also
  works in Safari and incognito windows (FR-004, SC-005). It needs no code change
  in the auth flow.
- **Risk**: whether the rewrite passes `Set-Cookie` and `302` responses
  untouched has to be verified (quickstart §4). One user reports about 500 ms of
  added latency per call through a rewrite.
- **Fallback**: if the rewrite fails either check, the backend serves the built
  SPA itself with `express.static` and an `index.html` fallback in `main.ts`.
  That needs no new dependency and means one service and one URL. The cost: a
  cold start then shows a blank page until the server wakes, so the loading state
  of FR-006 would need Render's own wake-up page.
- **Alternatives**:
  - `SameSite=None; Secure` cookies: blocked by Safari's tracking prevention and
    by incognito windows.
  - A custom domain with `app.` and `api.` subdomains: same site, but it costs
    money (out of scope).
  - Netlify or Vercel for the frontend: both also proxy, but the product owner
    chose Render.

## R3. Regions

- **Decision**: Render **Ohio** for both services, and Neon **AWS us-east-2
  (Ohio)**.
- **Rationale**: the server and the database in the same region keep each query
  at a few milliseconds. Mexico has no Render region. Ohio is as close as Oregon
  or Virginia, and it is shared by both providers.
- **Alternatives**: Virginia (`us-east-1`) works as well. It is the fallback if
  the gate fails only from Ohio.

## R4. Database connection

- **Decision**: one `DATABASE_URL` with Neon's **direct** (non-pooled)
  connection string and `sslmode=require`, used both by the app (through
  `@prisma/adapter-pg`) and by `prisma migrate deploy`.
- **Rationale**: one small instance with `pg`'s default pool of 10 stays far
  below the connection limit of Neon's smallest compute. The direct connection
  avoids PgBouncer's transaction mode, which breaks migrations (advisory locks),
  and keeps a single variable, as today.
- **Alternatives**: a pooled URL for the app plus a direct URL for migrations.
  It is unnecessary at this scale and adds a variable and a code path.

## R5. Migrations on every deploy

- **Decision**: run `npm run db:deploy --workspace=backend` as the **last step
  of the Render build command**.
- **Rationale**: Render's pre-deploy command is not available on free instances.
  In the build, a failed migration fails the build, and Render keeps serving the
  previous version (FR-016). Running migrations in the start command instead
  would add seconds to every cold start and would run on each wake-up.
- **Trade-off**: if a migration succeeds but the new version then fails its
  health check, the old code runs against the new schema. The project's
  migrations are additive, so this is acceptable. The guide notes it.

## R6. Refresh key

- **Decision**:
  - A new optional variable, `SCRAPER_REFRESH_KEY`, at least 32 characters. If
    it is unset or shorter, the key path is disabled and a warning is logged at
    boot.
  - `POST /api/scraper/refresh` gets a new `ScraperAccessGuard`. It allows the
    request when the `X-Refresh-Key` header matches the key, compared with
    `crypto.timingSafeEqual`. Otherwise it falls back to the current
    `JwtAuthGuard` + `ScraperAdminGuard`.
  - Key requests are recorded as `SCHEDULED` runs, or `MANUAL` when
    `force: true`. Both enum values already exist.
  - `GET /api/scraper/status` stays admin-only, for least privilege.
- **Rationale**:
  - A workflow cannot hold a Google session (FR-011).
  - A dedicated header keeps the key apart from the JWT bearer token.
  - Rotating the variable invalidates the old key (FR-012).
  - The key grants nothing but refreshing.
- **Alternatives**:
  - A long-lived admin JWT: it gives access to student data and dies on logout.
  - A separate endpoint for the workflow: duplicates validation, locking and
    error mapping.

## R7. Caching of API responses

- **Decision**: the backend sets `Cache-Control: no-store` on every `/api`
  response, with a small middleware in `main.ts`.
- **Rationale**: API responses now pass through a CDN-backed static site. No
  student's data may ever be cached and served to another student. This is cheap
  and removes the risk without depending on undocumented proxy behavior.
- **Alternatives**: trusting that Render does not cache rewritten responses was
  rejected, because the risk is cross-user data exposure.

## R8. Loading state while the server wakes

- **Decision**: keep the current «Cargando…» of `SessionRoot`. The static page
  loads instantly from the CDN, and the session request waits for the backend.
  After 5 s of waiting, add the line «Estamos encendiendo el servidor; puede
  tardar hasta un minuto.» The copy is short, with no new layout.
- **Rationale**: FR-006 asks for a loading state rather than a blank page. With
  the static site this already holds. The hint explains a wait that would
  otherwise look like a hang.
- **Alternatives**: a keep-alive pinger to avoid cold starts. Render discourages
  it, it spends the monthly hours, and the spec accepts the wait.

## R9. Scheduled refresh: when and which plans

- **Decision**:
  - `.github/workflows/refresh-catalog.yml`, triggered by `schedule` once a day
    at `15 12` UTC (06:15 in La Laguna) and by `workflow_dispatch`
    with two inputs:
    - `force` (boolean, default false);
    - `plans` (text, default: the repository variable `SCRAPER_PLANS`, which
      starts as `1`).
  - Steps:
    1. Wake the backend: `GET /api/health`, retrying for up to 3 min.
    2. For each plan, call `POST /api/scraper/refresh` with the key.
    3. Print the summary (`cached`, `status`, counts) to the job summary.
    4. Fail the job on a non-2xx response.
  - `concurrency: refresh-catalog` keeps two runs from overlapping.
  - The scheduled run only does something when the repository variable
    `SCRAPER_SCHEDULE_ENABLED` is `true`, so it stays off until the gate passes.
    A manual run always works.
  - In production:
    - `SCRAPER_CACHE_TTL_HOURS=70` (a 3-day window, product-owner decision
      of 2026-12-19);
    - `SCRAPER_REFRESH_ENABLED=false`, so the workflow is the only scheduler.
- **Rationale**:
  - The product owner asked for a refresh every 3 days: the offering changes
    little, and the portal gets fewer requests.
  - A daily check with a 70 h window refreshes on the third day: the runs 24 h
    and 48 h after a success skip, and the run 72 h after refreshes.
  - GitHub's scheduled runs often start late. With a 72 h window, a run that
    starts a few minutes earlier relative to the last success would see 71 h 59
    min and skip, which leaves a 4-day gap. The 2 h margin absorbs that. The
    portal still gets at most one request per plan every 3 days (SC-004).
  - A failed refresh is retried by the next day's check. The offering is then
    at most 4 days old, and the previous one stays in place meanwhile.
  - The production database starts empty, so the plan list cannot come from the
    catalog. A repository variable is explicit and easy to change.
- **Alternatives**:
  - `force: true` once a day: ignores the cache window, which the product owner
    asked to respect.
  - Reading the plans from `GET /api/catalog/plans`: it is empty on the first run.

## R10. Render build and start

- **Decision**, declared in `render.yaml`:
  - **Web service** (`runtime: node`, `plan: free`, region `ohio`):
    - `buildCommand`: `npm ci --include=dev && npm run build --workspace=backend && npm run db:deploy --workspace=backend`
    - `startCommand`: `npm run start:prod --workspace=backend`
    - `healthCheckPath`: `/api/health`
    - `NODE_VERSION=24`
    - the secrets marked `sync: false`, so they are entered in the dashboard and
      never committed (FR-017).
  - **Static site**:
    - `buildCommand`: `npm ci --include=dev && npm run build --workspace=frontend`
    - `staticPublishPath`: `apps/frontend/dist`
    - `VITE_API_URL=/api`
    - the two `routes` of R2.
  - Auto-deploy from `main` with `autoDeployTrigger: checksPass`, so Render
    deploys only after the CI checks pass.
  - `buildFilter` per service, so a frontend-only change does not rebuild the
    API and the other way round.
  - `JWT_SECRET` and `SCRAPER_REFRESH_KEY` use `generateValue: true`: Render
    creates a 256-bit value once and keeps it on later syncs.
- **Rationale**:
  - The backend `prebuild` already builds `@course-grid/shared` and runs
    `prisma generate`.
  - `--include=dev` keeps the Nest CLI, TypeScript and Prisma available even if
    `NODE_ENV=production` is set.
  - The Blueprint makes the setup reproducible (SC-006).
- **Google OAuth** (in the guide, not in code):
  - Add the static site origin to the authorized JavaScript origins, and its
    `/api/auth/google/callback` to the authorized redirect URIs.
  - Set the consent screen to **In production**, so any student can sign in.
    The `email` and `profile` scopes are not sensitive and need no verification.

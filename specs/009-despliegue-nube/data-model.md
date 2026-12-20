# Data Model: Despliegue en la nube con plan gratuito

This phase changes no database table: `schema.prisma` stays as it is. The "data"
of this phase is configuration. Secrets live only in the provider dashboards and
in GitHub (FR-012, FR-017). The repository holds names, never values.

## Backend web service (Render)

| Variable | Value in production | Secret | Notes |
| --- | --- | --- | --- |
| `NODE_VERSION` | `24` | no | Same as CI. |
| `DATABASE_URL` | Neon direct connection string, `sslmode=require` | yes | Used by the app and by `migrate deploy` (R4). |
| `GOOGLE_CLIENT_ID` | from Google Cloud | yes | Existing project. |
| `GOOGLE_CLIENT_SECRET` | from Google Cloud | yes | |
| `GOOGLE_CALLBACK_URL` | `https://<web>.onrender.com/api/auth/google/callback` | no | On the **static site** domain (R2). |
| `JWT_SECRET` | random, ≥ 32 characters | yes | Never the development value. |
| `JWT_EXPIRES_IN` | `7d` | no | Unchanged. |
| `FRONTEND_URL` | `https://<web>.onrender.com` | no | Redirect after login and CORS origin. |
| `COOKIE_SECURE` | `true` | no | HTTPS only. |
| `SCRAPER_CACHE_TTL_HOURS` | `70` | no | A 3-day window (R9). |
| `SCRAPER_REFRESH_ENABLED` | `false` | no | The workflow is the only scheduler (R9). |
| `SCRAPER_RETRY_ATTEMPTS` | `3` | no | Unchanged. |
| `SCRAPER_STALE_RUN_MINUTES` | `15` | no | Unchanged. |
| `SCRAPER_ADMIN_EMAILS` | the product owner's email | yes | Kept private. |
| `SCRAPER_REFRESH_KEY` | random, ≥ 32 characters | yes | **New** (R6). Unset or shorter disables the key path. |
| `PORT` | set by Render | no | `main.ts` already reads it. |

## Frontend static site (Render)

| Variable | Value | Notes |
| --- | --- | --- |
| `NODE_VERSION` | `24` | Build only. |
| `VITE_API_URL` | `/api` | Same-site calls through the rewrite (R2). Read at build time. |

Routes, in order: `/api/*` is rewritten to `https://<api>.onrender.com/api/*`,
then `/*` to `/index.html`.

## GitHub repository

| Name | Kind | Value | Used by |
| --- | --- | --- | --- |
| `SCRAPER_REFRESH_KEY` | secret | same value as the backend variable | `refresh-catalog.yml` |
| `APP_URL` | variable | `https://<web>.onrender.com` | `refresh-catalog.yml`. Calls go through the same public URL as the students. |
| `SCRAPER_PLANS` | variable | `1` | Plans refreshed by the schedule (R9). |
| `SCRAPER_SCHEDULE_ENABLED` | variable | unset until the portal gate passes, then `true` | Turns the daily run on (FR-001). Manual runs work without it. |

## Refresh key: lifecycle

1. Generate it, for example with `openssl rand -hex 32`.
2. Store it as a Render variable and as a GitHub secret. Nowhere else.
3. To rotate it, generate a new value, update both places, and redeploy the web
   service. The old value stops working at once.
4. Requests with a missing or wrong key fall through to the admin session check.
   Without a session they get `401` (contract
   [refresh-key.md](./contracts/refresh-key.md)).

## One-time catalog copy (FR-001a)

Production starts with the catalog of the last successful local scrape. It is
copied once, data only, after `migrate deploy` has created the schema in Neon:

- copied: `AcademicPlan`, `Subject`, `Professor`, `CourseOffering`,
  `ClassSession`, `ScrapeRun`;
- never copied: `User` and every table that belongs to a student (approved
  subjects, selections, exclusions, saved schedules).

The copy keeps the ids, so later refreshes update these rows instead of
duplicating them. `ScrapeRun` comes along so the cache window knows when the
offering was last refreshed.

## Existing records involved

- **`ScrapeRun`** (unchanged): each refresh, scheduled or manual, leaves its row
  with `triggeredBy`, `status` and counts. A run that only found a fresh cache
  creates no row and returns `cached: true`.

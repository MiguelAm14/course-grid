# Web Scraper Implementation

This document describes the ASP.NET Web Forms scraper used by the backend to
extract the academic schedule offering from the ITLALAGUNA source.

## Overview

The target site (`https://apps2.itlalaguna.edu.mx/horarios/login.aspx`) is an
ASP.NET Web Forms page. Submitting its search form requires the hidden security
fields (`__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`) that are
rendered on the initial GET. The scraper therefore follows a strict two-step
flow: load the form, then submit it.

The implementation lives in `apps/backend/src/scraper/` and follows a
separation-of-responsibilities design: HTTP transport, HTML parsing, and
orchestration are isolated from each other.

## Request flow

1. **Initial GET** — `AspNetFormClient.get()` requests the target URL with a
   real browser `User-Agent`. Any `Set-Cookie` headers are stored in an
   in-memory cookie jar.
2. **Extract tokens** — `HorariosHtmlParser.extractHiddenTokens()` loads the
   HTML with Cheerio and reads:
   - `#__VIEWSTATE`
   - `#__VIEWSTATEGENERATOR`
   - `#__EVENTVALIDATION`
3. **Form POST** — `AspNetFormClient.postForm()` sends a
   `Content-Type: application/x-www-form-urlencoded` request to the same URL
   with the three tokens plus the search parameters (for example
   `ddlPlan=a` and `btnConsultar=Consultar`). The same cookie jar is reused so
   the ASP.NET session is preserved.
4. **Parse results** — `HorariosHtmlParser.parseHorariosTable()` iterates over
   `#gvHorarios tbody tr`, groups rows by `clave + sección`, and builds one
   `CourseOffering` per group. Each weekday column with an assigned classroom
   becomes a `CourseSession`; a `.hh-exc` cell overrides the base time for that
   day.

## Components

| File | Responsibility |
| --- | --- |
| `aspnet-form.client.ts` | Axios wrapper with browser headers, a manual cookie jar, `x-www-form-urlencoded` serialization and retries for transient failures. Stateless: the cookie jar is passed by the caller. |
| `horarios-html.parser.ts` | Pure Cheerio transformations. Extracts the hidden tokens and maps the results table. No I/O. |
| `catalog-mapper.ts` | Pure normalization: `HH:MM` to minutes, Spanish weekdays to `Weekday`, duplicate detection and session validation. |
| `horarios-scraper.service.ts` | Orchestrates the two-step flow and builds the POST payload. Security tokens are injected last so callers can never override them. |
| `catalog-persistence.service.ts` | Transactional upsert of the catalog snapshot, session replacement and soft delete of missing offerings. |
| `scrape-run.service.ts` | `ScrapeRun` lifecycle, cache metadata and the status payload. |
| `scraper-refresh.service.ts` | Orchestrates cache check → scrape → normalize → persist and the per-plan lock. |
| `scrape-scheduler.service.ts` | Hourly refresh of stale plans (24 h TTL). |
| `guards/scraper-admin.guard.ts` | Temporary bearer-token guard for the admin endpoints (replaced by JWT in US-02.9). |
| `scraper.controller.ts` | Exposes `POST /api/scraper/refresh` and `GET /api/scraper/status`. |
| `dto/refresh-catalog.dto.ts`, `dto/scraper-status-query.dto.ts` | Request bodies/query parameters for the admin endpoints. |
| `scraper.module.ts` | Wires the providers, guard and controller into NestJS. |

## Data model

The response contract is shared between backend and frontend in
`packages/shared/src/scraper.ts`:

```ts
type DiaSemana = 'Lunes' | 'Martes' | 'Miércoles' | 'Jueves' | 'Viernes';

interface CourseSession {
  dia: DiaSemana;
  horaInicio: string;
  horaFin: string;
  salon: string;
}

interface CourseOffering {
  materia: string;
  profesor: string;
  clave: string;
  seccion: string;
  horarios: CourseSession[];
  creditos: number | null;
  ultimaActualizacion: string;
}
```

Fields are extracted by CSS class (`.c-clave`, `.c-grupo`, `.c-materia`,
`.c-cat`). The base time comes from `.c-horario .hh`, and the classroom and
possible time exception for each weekday come from the columns
`td:nth-child(5)` through `td:nth-child(9)`. `ultimaActualizacion` is the
scrape timestamp. **`creditos` is always `null`**: the source grid does not
expose credits; the field is reserved for the persistence layer. Until another
source provides them, the frontend shows no credits anywhere (product-owner
decision of 2026-12-19).

## API

The `api` prefix is set globally in `main.ts` (`app.setGlobalPrefix('api')`).
Write and status endpoints require an authenticated administrator: a valid
session JWT (via the `cg_session` cookie or `Authorization: Bearer <jwt>`) whose
email is in `SCRAPER_ADMIN_EMAILS`. The refresh endpoint also accepts the
`X-Refresh-Key` header (see [Production](#production)).

### `POST /api/scraper/refresh`

```http
POST /api/scraper/refresh
Authorization: Bearer <token>
Content-Type: application/json

{
  "ddlPlan": "a",
  "force": false
}
```

Runs the full pipeline (scrape → normalize → persist → close `ScrapeRun`) and
returns a `ScrapeRunSummary`:

```json
{
  "runId": "f0b6c1e2-…",
  "plan": "a",
  "status": "SUCCESS",
  "triggeredBy": "MANUAL",
  "startedAt": "2026-11-06T10:00:00.000Z",
  "finishedAt": "2026-11-06T10:00:05.000Z",
  "counts": {
    "offeringsFound": 36,
    "offeringsNew": 36,
    "offeringsUpdated": 0,
    "offeringsDeactivated": 0
  },
  "cached": false,
  "errorCode": null,
  "errorMessage": null
}
```

- `force: false` with a fresh cache returns the last successful run with
  `cached: true` and never calls the portal.
- `force: true` always queries the portal.
- With a valid `X-Refresh-Key`, no session is needed. The run is recorded as
  `SCHEDULED`, or `MANUAL` when `force: true`. A missing or wrong key falls
  through to the session check.
- Errors: `400` missing `ddlPlan`, `401` missing/invalid session, `403`
  authenticated non-admin, `409` refresh already in progress for that plan,
  `502` portal/unexpected-empty/parse failure, `500` persistence or internal
  failure, `503` admin allowlist not configured.

### `GET /api/scraper/status?plan=<code>`

Returns the cache status: `lastSuccessAt`, `isStale`, `nextRefreshAt`,
`cacheTtlHours` and `lastRun` (including `errorCode`/`errorMessage`). An unknown
plan returns `404`.

### `GET /api/catalog/plans` and `GET /api/catalog/offerings?plan=<code>`

Public read endpoints for the active catalog. They return only `isActive`
offerings with sessions formatted as `HH:MM`. The full contract lives in
[`specs/001-scraper-horarios-cache/contracts/openapi.yaml`](../specs/001-scraper-horarios-cache/contracts/openapi.yaml).

## Configuration

Values in `constants.ts`:

- `HORARIOS_URL` — target page.
- `BROWSER_USER_AGENT` — browser User-Agent sent on every request.
- `DEFAULT_BUTTON_VALUE` — fixed `btnConsultar` value sent on every POST.
- `HORARIOS_TABLE_SELECTOR` — results grid selector.
- `REQUEST_TIMEOUT_MS` — per-request timeout.

Environment variables (see `apps/backend/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `SCRAPER_ADMIN_EMAILS` | — | Comma-separated emails allowed to use the admin endpoints. Missing/blank → `503`. |
| `SCRAPER_CACHE_TTL_HOURS` | `24` | Hours a successful snapshot stays valid. |
| `SCRAPER_REFRESH_ENABLED` | `true` | Enables the hourly scheduled refresh. |
| `SCRAPER_RETRY_ATTEMPTS` | `3` | HTTP attempts per request (including the first). |
| `SCRAPER_STALE_RUN_MINUTES` | `15` | Age after which a `RUNNING` run is considered orphaned. |
| `SCRAPER_REFRESH_KEY` | — | Key accepted in `X-Refresh-Key` by the refresh endpoint. Unset or shorter than 32 characters disables it (the server logs a warning). Compared in constant time. |

## Production

In production ([deployment.md](./deployment.md)) the free server sleeps when
idle, so it cannot run the hourly scheduler:

- `SCRAPER_REFRESH_ENABLED=false` and `SCRAPER_CACHE_TTL_HOURS=70`.
- The GitHub Actions workflow
  [`refresh-catalog.yml`](../.github/workflows/refresh-catalog.yml) runs once a
  day. It wakes the server with `GET /api/health` and calls the refresh with
  `X-Refresh-Key` for each plan in `SCRAPER_PLANS`. The 70 h window means the
  portal is contacted about every 3 days, and a failed day is retried the next
  day.
- The scheduled run only acts when the repository variable
  `SCRAPER_SCHEDULE_ENABLED` is `true`. A manual run (`workflow_dispatch`, with
  an optional `force`) works without it.
- The key only authorizes the refresh: `/api/scraper/status` still needs an
  admin session.

## Shared package

`packages/shared` is an npm workspace compiled to `dist`. The backend depends
on `@course-grid/shared` and rebuilds it automatically through the
`prebuild`, `prestart:dev`, and `pretest` hooks. To build it manually:

```bash
npm run build:shared
```

## Testing

Unit tests cover the parser, the normalization mapper, retries, persistence
(mocked), the scrape-run lifecycle, the scheduler, the admin guard, catalog
formatting and error classification/mapping.

```bash
npm test --workspace=backend
```

E2E tests run against PostgreSQL and use a fake portal client, so they never call
the real site:

```bash
npm run test:e2e --workspace=backend
```

## Related docs and limitations

- Persistence and cache semantics: [`database.md`](./database.md).
- HTTP contract: [`specs/001-scraper-horarios-cache/contracts/openapi.yaml`](../specs/001-scraper-horarios-cache/contracts/openapi.yaml).
- The admin bearer guard is temporary until US-02.9 (JWT).
- The per-plan refresh lock is in-process; multiple backend instances would need
  a database-level lock.
- A scrape with zero offerings is treated as a failure and never empties the
  catalog.

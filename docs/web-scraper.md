# Web Scraper Implementation

This document describes the scraper the backend uses to extract the academic
schedule offering from the ITLALAGUNA portal.

## Overview

The target site is a public page that renders the groups of one study plan per
request: `https://apps3.itlalaguna.edu.mx/horarios/?plan=<code>` (for example
`?plan=1` for Ingeniería en Sistemas Computacionales). It needs no form tokens,
cookies or session, so a scrape is a single GET followed by HTML parsing.

The portal offers no JSON endpoint and sends no CORS headers, so the browser
cannot read it directly. The backend downloads it, normalizes it and stores a
snapshot in PostgreSQL; the app keeps working while the portal is down, and
saved schedules keep the groups the portal later removes (soft delete).

Until December 2026 the portal was an ASP.NET Web Forms page at
`apps2.itlalaguna.edu.mx/horarios/login.aspx` that needed a GET, the
`__VIEWSTATE` tokens and a POST. That host no longer exists. The plan codes and
the results grid markup stayed the same.

The implementation lives in `apps/backend/src/scraper/` and keeps HTTP
transport, HTML parsing and orchestration apart.

## Request flow

1. **Build the URL** — `planUrl()` in `horarios-scraper.service.ts` sets the
   `plan` query parameter on `HORARIOS_URL`.
2. **GET** — `PortalClient.getHtml()` requests it through the
   [pacer](#pacing-and-blocks) with a real browser `User-Agent` and retries
   transient failures (timeouts, `5xx`). A block (403, 429 or a traffic check
   page) is never retried.
3. **Careers** — `HorariosHtmlParser.parsePlanOptions()` reads the
   `<select id="plan">` of the same page (code = option value, case kept; name =
   option text). `CatalogPersistenceService.upsertPlanNames()` creates the new
   careers and updates changed names, and never deletes one. It runs on every
   page read, even when the requested plan has no groups.
4. **Parse** — `HorariosHtmlParser.parseHorariosTable()` iterates over
   `#tablaHorarios tbody tr`, groups rows by `clave + sección`, and builds one
   `CourseOffering` per group. Each weekday cell with an assigned classroom
   becomes a `CourseSession`; a `.hh-exc` in the cell overrides the base time
   for that day.

## Components

| File | Responsibility |
| --- | --- |
| `portal.client.ts` | Axios wrapper: browser headers, timeout and retries with exponential backoff. GET only. Detects blocks (`PORTAL_BLOCKED`). |
| `portal-pacer.ts` | Gate for every portal request: one at a time, 30 ± 10 s apart, and a 6 h pause after a block. |
| `horarios-html.parser.ts` | Pure Cheerio transformation of the results table. No I/O. |
| `horarios-scraper.service.ts` | `fetchPage(planCode)`: builds the plan URL, downloads the page once and parses the groups and the career list. |
| `catalog-mapper.ts` | Pure normalization: `HH:MM` to minutes, Spanish weekdays to `Weekday`, duplicate detection and session validation. |
| `catalog-persistence.service.ts` | Transactional upsert of the catalog snapshot, session replacement and soft delete of missing offerings. |
| `scrape-run.service.ts` | `ScrapeRun` lifecycle, cache metadata and the status payload. |
| `scraper-refresh.service.ts` | Orchestrates cache check → scrape → normalize → persist and the per-plan lock. |
| `scrape-scheduler.service.ts` | Hourly refresh of every stale career, one at a time; stops on `PORTAL_BLOCKED`. |
| `guards/scraper-admin.guard.ts` | Allows only sessions whose email is in `SCRAPER_ADMIN_EMAILS`. |
| `guards/scraper-access.guard.ts` | Refresh endpoint: a valid `X-Refresh-Key` or an admin session. |
| `scraper.controller.ts` | Exposes `POST /api/scraper/refresh` and `GET /api/scraper/status`. |
| `dto/refresh-catalog.dto.ts`, `dto/scraper-status-query.dto.ts` | Request bodies/query parameters for the admin endpoints. |
| `scraper.module.ts` | Wires the providers, guards and controller into NestJS. |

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
`.c-cat`). The base time comes from `.c-horario .hh`, and the classroom
(`.aula`) and possible time exception (`.hh-exc`) for each weekday come from
the five `td.c-dia` cells, Monday to Friday in column order. The other columns
(`% Req.`, prerequisites, corequisites) are ignored. `ultimaActualizacion` is the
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
- `ddlPlan` keeps its original name: it is the plan code sent to the portal as
  `?plan=`.
- Errors: `400` missing `ddlPlan`, `401` missing/invalid session, `403`
  authenticated non-admin, `409` refresh already in progress for that plan,
  `502` portal/unexpected-empty/parse failure, `500` persistence or internal
  failure, `503` admin allowlist not configured **or the portal blocked the
  request (`PORTAL_BLOCKED`)**.

### `GET /api/scraper/status?plan=<code>`

Returns the cache status: `lastSuccessAt`, `isStale`, `nextRefreshAt`,
`cacheTtlHours` and `lastRun` (including `errorCode`/`errorMessage`). An unknown
plan returns `404`.

### `GET /api/catalog/plans` and `GET /api/catalog/offerings?plan=<code>`

Public read endpoints for the active catalog. They return only `isActive`
offerings with sessions formatted as `HH:MM`. The full contract lives in
[`specs/001-scraper-horarios-cache/contracts/openapi.yaml`](../specs/001-scraper-horarios-cache/contracts/openapi.yaml).

## Pacing and blocks

The portal asks bots not to read it (`robots.txt`), so the volume stays minimal
(spec [010](../specs/010-elegir-carrera/spec.md)): one request per career every
3 days.

- `PortalPacer` runs every portal request one at a time and waits
  `30 s ± 10 s` after the end of the previous one, whatever the trigger
  (workflow, hourly cron or a forced manual refresh). Cache hits never reach it.
- A `403`, a `429` or a Cloudflare check page (`cf-chl`, `challenge-platform`,
  `cf_chl_opt`, «Just a moment…» without the grid) raises `PORTAL_BLOCKED`. It
  is not retried, answers `503`, and is stored in the run like any other code.
- After a block the pacer refuses every portal request for 6 hours, in memory.
  The hourly cron and the workflow also stop at the first block.

## Configuration

Values in `constants.ts`:

- `HORARIOS_URL` — target page; the plan goes in the `plan` query parameter.
- `BROWSER_USER_AGENT`, `BROWSER_ACCEPT` — browser headers sent on every
  request.
- `HORARIOS_ROW_SELECTOR` — rows of the results grid.
- `REQUEST_TIMEOUT_MS` — per-request timeout.

Environment variables (see `apps/backend/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `SCRAPER_ADMIN_EMAILS` | — | Comma-separated emails allowed to use the admin endpoints. Missing/blank → `503`. |
| `SCRAPER_CACHE_TTL_HOURS` | `24` | Hours a successful snapshot stays valid. |
| `SCRAPER_REFRESH_ENABLED` | `true` | Enables the hourly scheduled refresh. |
| `SCRAPER_RETRY_ATTEMPTS` | `3` | HTTP attempts per request (including the first). |
| `SCRAPER_STALE_RUN_MINUTES` | `15` | Age after which a `RUNNING` run is considered orphaned. |
| `SCRAPER_PORTAL_GAP_SECONDS` | `30` | Base pause between two portal requests. Leave the default in production; lower it only for local runs. |
| `SCRAPER_PORTAL_JITTER_SECONDS` | `10` | Random ± variation of that pause. Must not exceed the gap, or both fall back to the defaults. |
| `SCRAPER_REFRESH_KEY` | — | Key accepted in `X-Refresh-Key` by the refresh endpoint. Unset or shorter than 32 characters disables it (the server logs a warning). Compared in constant time. |

## Production

In production ([deployment.md](./deployment.md)) the free server sleeps when
idle, so it cannot run the hourly scheduler:

- `SCRAPER_REFRESH_ENABLED=false` and `SCRAPER_CACHE_TTL_HOURS=70`.
- The GitHub Actions workflow
  [`refresh-catalog.yml`](../.github/workflows/refresh-catalog.yml) runs once a
  day. It wakes the server with `GET /api/health`, then refreshes **every
  career the API lists** (`GET /api/catalog/plans`), one at a time, with
  `X-Refresh-Key`. The list is read again after each refresh, so careers the
  portal adds are included in the same run. The step summary has one line per
  career, and a `503` (block) stops the run. The server spaces the portal
  requests, so the whole run takes about 6–8 minutes with 11 careers. The 70 h
  window means each career contacts the portal about every 3 days, and a failed
  day is retried the next day.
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

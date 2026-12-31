# Contract: refreshing every career

FR-001, FR-004…FR-010, SC-003, SC-004. Decisions: [research.md](../research.md)
R1–R5.

## `POST /api/scraper/refresh` (unchanged shape)

The request is unchanged: `{ "ddlPlan": "<code>", "force"?: boolean }`, with
the `X-Refresh-Key` header or an admin session. The response stays
`ScrapeRunSummary`. What changes is the behaviour.

1. **Cache**: a career with a successful run inside the TTL returns it with
   `cached: true` and does not touch the portal or the pacer (FR-005).
2. **Pacer**: the portal request waits its turn. It starts at least
   `gap ± jitter` seconds (30 ± 10 by default) after the previous portal request
   of the process ended, whatever triggered it (FR-006, FR-007). The HTTP request
   therefore can take up to about 40 s plus the fetch.
3. **Career list**: a successful page read saves every career listed in the
   page's `<select id="plan">` (code + name). This also happens when the page
   has no groups for the requested career (FR-001).
4. **Block**:
   - A portal answer of 403 or 429, or a challenge page, ends the run with
     `status: FAILED`, `errorCode: 'PORTAL_BLOCKED'`, and the endpoint returns
     **503**.
   - For the next 6 hours every refresh of any career that needs the portal
     returns 503 `PORTAL_BLOCKED` at once, without contacting the portal.
     Cached careers still return their cached run (FR-008, FR-009).

| Status | Meaning |
| --- | --- |
| 200/201 | `ScrapeRunSummary` (fresh or cached) |
| 409 | `ALREADY_RUNNING` for that career |
| 502 | `PORTAL_UNAVAILABLE`, `EMPTY_RESULT`, `PARSE_FAILED` (unchanged) |
| **503** | **`PORTAL_BLOCKED`**: stop asking. |
| 500 | `PERSISTENCE_FAILED`, `INTERNAL_ERROR` |

## `ScrapeErrorCode` (changed)

```ts
export type ScrapeErrorCode =
  | 'PORTAL_UNAVAILABLE'
  | 'PORTAL_BLOCKED'      // new: 403, 429 or challenge page; never retried
  | 'EMPTY_RESULT'
  | 'PARSE_FAILED'
  | 'PERSISTENCE_FAILED'
  | 'ALREADY_RUNNING'
  | 'STALE_RUN_RECOVERED'
  | 'INTERNAL_ERROR';
```

`GET /api/scraper/status?plan=` shows it in `lastRun.errorCode` like any other
failure (FR-009).

## Block detection (`PortalClient`)

| Portal answer | Result | Retried? |
| --- | --- | --- |
| 200 with `#tablaHorarios` | HTML | — |
| 200, 403 or 503 whose body has `cf-chl`, `challenge-platform`, `cf_chl_opt`, or the title «Just a moment...» without `#tablaHorarios` | `PORTAL_BLOCKED` | No |
| 403 | `PORTAL_BLOCKED` | No |
| 429 | `PORTAL_BLOCKED` | No |
| Other 5xx, timeout, network error | `PORTAL_UNAVAILABLE` after retries | Yes, as today (each retry also waits for the pacer) |
| 404 or another 4xx | `PORTAL_UNAVAILABLE` | No |

## Local cron (`ScrapeSchedulerService`)

- Hourly, when `SCRAPER_REFRESH_ENABLED=true`:
  1. It reads every known career and refreshes the stale ones one by one (the
     pacer spaces them).
  2. After each refresh it re-reads the list, so careers learned in this run are
     included.
  3. On `PORTAL_BLOCKED` it stops the loop and logs the careers left
     unattempted.
- Production keeps the cron off and uses the workflow (DE-01).

## Parser (`HorariosHtmlParser`)

```ts
parsePlanOptions(html: string): Array<{ code: string; name: string }>;
```

- Reads `select#plan option[value]`.
- Skips empty values and trims names.
- Keeps the code's case and drops duplicate codes, keeping the first.
- Returns `[]` when the select is missing; that is not an error.

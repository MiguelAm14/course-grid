# Contract: refresh with the refresh key

`POST /api/scraper/refresh` keeps its request body and response. Only the ways to
authorize it change.

## Request

```http
POST /api/scraper/refresh
Content-Type: application/json
X-Refresh-Key: <SCRAPER_REFRESH_KEY>

{ "ddlPlan": "1", "force": false }
```

The existing admin path still works:
`Authorization: Bearer <JWT>` or the `cg_session` cookie, with an email in
`SCRAPER_ADMIN_EMAILS`.

## Authorization order (`ScraperAccessGuard`)

1. `SCRAPER_REFRESH_KEY` is configured (≥ 32 characters) and `X-Refresh-Key`
   matches it (constant-time comparison): **allow**. The run is recorded as
   `SCHEDULED`, or `MANUAL` when `force` is `true`.
2. Otherwise, apply the current checks: `JwtAuthGuard`, then `ScraperAdminGuard`.
   The run is recorded as `MANUAL`.

A wrong key is never reported as such. The request simply continues to step 2,
so the response is the same as having no key: `401` without a session.

## Responses

The `ScrapeRunSummary` from `@course-grid/shared` is unchanged.

| Case | Status | Body |
| --- | --- | --- |
| Fresh cache, `force: false` | `200` | `cached: true`, last successful run |
| Refreshed | `200` | `cached: false`, `status: SUCCESS`, counts |
| Missing `ddlPlan` | `400` | unchanged |
| No valid key and no session | `401` | unchanged |
| Session without admin email | `403` | unchanged |
| Refresh already running for the plan | `409` | unchanged |
| Portal error, empty result, parse error | `502` | unchanged; the previous catalog is kept |
| Admin allowlist empty and no valid key | `503` | unchanged |

`GET /api/scraper/status` keeps the admin-only guard. The key does not open it.

## Tests

- **Unit** (`scraper-access.guard.spec.ts`):
  - a valid key passes;
  - a wrong key, or one of a different length, falls through;
  - a key shorter than 32 characters in the config is ignored;
  - an unset key keeps today's behavior.
- **E2E** (`test/scraper.e2e-spec.ts`):
  - with the key, `200` and a `SCHEDULED` run;
  - with `force`, a `MANUAL` run;
  - with a wrong key and no session, `401`;
  - `GET /status` with the key, `401`.

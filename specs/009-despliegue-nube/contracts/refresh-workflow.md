# Contract: refresh workflow

File: `.github/workflows/refresh-catalog.yml`.

## Triggers

| Trigger | When | Inputs |
| --- | --- | --- |
| `schedule` | `15 12 * * *` (UTC), once a day; it refreshes only when the 3-day window has passed | none: `force=false`, plans from `vars.SCRAPER_PLANS` |
| `workflow_dispatch` | by hand, from the Actions tab or `gh workflow run refresh-catalog.yml` | `force` (boolean, default `false`); `plans` (text, optional, comma-separated; empty means `vars.SCRAPER_PLANS`) |

## Configuration

| Name | Kind | Purpose |
| --- | --- | --- |
| `secrets.SCRAPER_REFRESH_KEY` | secret | `X-Refresh-Key` header |
| `vars.APP_URL` | variable | Public URL of the static site; calls go to `${APP_URL}/api/...` |
| `vars.SCRAPER_PLANS` | variable | Default plan list (`1`) |
| `vars.SCRAPER_SCHEDULE_ENABLED` | variable | `true` turns the scheduled run on. It stays unset until the portal gate passes (FR-001). Manual runs ignore it. |

Other settings:

- Permissions: `contents: read` only.
- Concurrency: group `refresh-catalog`, `cancel-in-progress: false`.
- Timeout: 15 min per job.

## Steps

1. **Wake**: `curl --fail --max-time 120 ${APP_URL}/api/health`, retried up to
   3 times. If the server never answers, the job fails.
2. **Refresh**: for each plan, `POST ${APP_URL}/api/scraper/refresh` with
   `{"ddlPlan": "<plan>", "force": <force>}` and the key header. The key is never
   echoed: the value goes through `env`, and GitHub masks secrets in the logs.
3. **Report**: append one line per plan to `$GITHUB_STEP_SUMMARY`, for example
   `1: actualizado (SUCCESS, 812 grupos)` or `1: vigente, no hacía falta`.
4. **Result**: the job fails if any plan got a non-2xx response, so the run shows
   red in the Actions tab (FR-013).

## Validation

- Run it by hand with `force=false` right after a refresh: the summary says the
  cache was fresh, and the database has no new `ScrapeRun` row.
- Run it with `force=true`: a new `MANUAL` run appears.
- Run it with a wrong secret: the job fails with `401`.
- Without `APP_URL` or the secret, the job ends green with a note that there is
  nothing to refresh yet.
- With `SCRAPER_SCHEDULE_ENABLED` unset, the scheduled run is skipped.

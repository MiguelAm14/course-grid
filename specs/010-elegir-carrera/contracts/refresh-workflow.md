# Contract: `.github/workflows/refresh-catalog.yml`

FR-004, FR-010, SC-002. It replaces the fixed plan list of DE-01. Decision:
[research.md](../research.md) R4.

## Triggers and configuration

| Item | Before | Now |
| --- | --- | --- |
| `schedule` | daily 12:15 UTC | unchanged |
| `workflow_dispatch.inputs.force` | boolean | unchanged |
| `workflow_dispatch.inputs.plans` | comma-separated list | **removed** |
| `vars.SCRAPER_PLANS` | plans to refresh | **removed** (the product owner can delete the variable) |
| `vars.APP_URL`, `secrets.SCRAPER_REFRESH_KEY`, `vars.SCRAPER_SCHEDULE_ENABLED` | — | unchanged |
| `timeout-minutes` | 15 | 25 |
| per-request `curl --max-time` | 300 | 300 |

## Loop

```text
wake the server (GET /api/health)
attempted = {}
repeat:
  plans = GET /api/catalog/plans → codes, in the order received
  next  = first code not in attempted
  if none: stop
  POST /api/scraper/refresh { ddlPlan: next, force } with X-Refresh-Key
  attempted += next
  2xx cached → "vigente"; 2xx fresh → "actualizada (N grupos)"
  503        → "bloqueada": mark every remaining code "no intentada por bloqueo", stop
  other      → "falló (HTTP code) message", continue
```

- The workflow never sleeps. The server's pacer spaces portal requests, and
  cached careers answer at once.
- The key reaches curl only through a header file, as today.
- If the career list cannot be read, the step fails with that message.

## Step summary (FR-010)

One line per career, in Spanish, with the code and display name from the API:

```text
### Actualización de la oferta
- 3 INGENIERIA ELECTRICA: actualizada (108 grupos)
- 1 INGENIERIA EN SISTEMAS COMPUTACIONALES: vigente, no hacía falta
- 2 INGENIERIA INDUSTRIAL: portal bloqueado (HTTP 503)
- 4 INGENIERIA MECANICA: no intentada por el bloqueo
```

## Exit status

- **Fails** if any career failed or the portal blocked, so the run shows red and
  GitHub notifies the owner.
- **Passes** when every career is updated or still fresh.

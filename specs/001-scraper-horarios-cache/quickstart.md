# Quickstart: Scraper de horarios con caché

**Feature**: `001-scraper-horarios-cache` | **Date**: 2026-11-06

Guía para validar la feature de punta a punta. No contiene la implementación; los
detalles están en [plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Dependencias instaladas desde la raíz del repo.
- Un plan académico válido del portal (el valor de `ddlPlan`, por ejemplo `a`).

## Preparación

```bash
npm install
cp apps/backend/.env.example apps/backend/.env   # PowerShell: Copy-Item
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
```

Agrega estas variables a `apps/backend/.env` (se documentan en `.env.example`):

```dotenv
SCRAPER_ADMIN_TOKEN=dev-admin-token
SCRAPER_CACHE_TTL_HOURS=24
SCRAPER_REFRESH_ENABLED=true
SCRAPER_RETRY_ATTEMPTS=3
SCRAPER_STALE_RUN_MINUTES=15
```

Levanta la aplicación:

```bash
npm run dev
```

## Escenario 1 — Primer refresco manual

```bash
curl -X POST http://localhost:3000/api/scraper/refresh \
  -H "Authorization: Bearer dev-admin-token" \
  -H "Content-Type: application/json" \
  -d '{"ddlPlan":"a"}'
```

PowerShell:

```powershell
$headers = @{ Authorization = "Bearer dev-admin-token" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/scraper/refresh `
  -Headers $headers -ContentType 'application/json' -Body '{"ddlPlan":"a"}'
```

**Esperado**: `status = "SUCCESS"`, `counts.offeringsFound > 0`, `cached = false`.
En la base aparece un `ScrapeRun` `SUCCESS` y las tablas `AcademicPlan`,
`Subject`, `Professor`, `CourseOffering` y `ClassSession` quedan pobladas.

## Escenario 2 — Caché vigente (sin `force`)

Repite la petición del escenario 1 dentro de las 24 h.

**Esperado**: `cached = true`, `status = "SUCCESS"`, **sin** una nueva fila en
`ScrapeRun` y sin tráfico al portal.

## Escenario 3 — Refresco forzado e idempotencia

```bash
curl -X POST http://localhost:3000/api/scraper/refresh \
  -H "Authorization: Bearer dev-admin-token" \
  -H "Content-Type: application/json" \
  -d '{"ddlPlan":"a","force":true}'
```

**Esperado**: nueva corrida `SUCCESS`; `counts.offeringsNew = 0` si el catálogo no
cambió; el total de ofertas no se duplica:

```sql
SELECT count(*) FROM "CourseOffering" o
JOIN "Subject" s ON s.id = o."subjectId"
WHERE s."planId" = (SELECT id FROM "AcademicPlan" WHERE code = 'a');
```

## Escenario 4 — Catálogo activo

```bash
curl http://localhost:3000/api/catalog/plans
curl "http://localhost:3000/api/catalog/offerings?plan=a"
```

**Esperado**: solo ofertas con `isActive = true`, sesiones en `HH:MM`, días en
español y orden determinista por clave/sección/día. Un plan inexistente devuelve
`404`.

## Escenario 5 — Estado de la caché

```bash
curl -H "Authorization: Bearer dev-admin-token" \
  "http://localhost:3000/api/scraper/status?plan=a"
```

**Esperado**: `lastSuccessAt`, `isStale = false`, `nextRefreshAt`,
`cacheTtlHours = 24` y el resumen de `lastRun`.

## Escenario 6 — Autorización

| Petición | Esperado |
| --- | --- |
| Sin header `Authorization` | `401` |
| Token incorrecto | `401` |
| `SCRAPER_ADMIN_TOKEN` ausente en el servidor | `503` |
| Token correcto | `200` |

## Escenario 7 — Corrida fallida conserva el catálogo

Forzar un fallo (por ejemplo, apagar la red o usar un `ddlPlan` que devuelva cero
ofertas con `force: true`). Luego consulta el catálogo de nuevo.

**Esperado**: la corrida queda `FAILED` con `errorCode`/`errorMessage`; el
catálogo anterior sigue completo y `GET /api/catalog/offerings` no pierde ofertas.
Un scrape vacío **no** desactiva nada.

## Escenario 8 — Concurrencia

Dispara dos refrescos simultáneos para el mismo plan con `force: true`.

**Esperado**: uno responde `200` y el otro `409` (`ALREADY_RUNNING`); solo hay una
corrida nueva.

## Pruebas automatizadas

```bash
# Unitarias (sin base de datos)
npm test --workspace=backend

# e2e (requiere PostgreSQL migrado y DATABASE_URL)
npm run test:e2e --workspace=backend

# Verificación completa
npm run lint:check --workspace=backend
npm run build --workspace=backend
```

**Esperado**: todos los comandos en verde. Los e2e cubren persistencia,
idempotencia, soft delete, scrape vacío, autorización, `409` y estado de corridas.
El cliente del portal se reemplaza por un doble: no se llama al sitio real.

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| `401` con token correcto | Header mal formado | Usa `Authorization: Bearer <token>` |
| `503` en refresh/status | `SCRAPER_ADMIN_TOKEN` no definido | Agrégalo a `.env` y reinicia |
| `502 PORTAL_UNAVAILABLE` | Portal caído o cambió el HTML | Revisa `ScrapeRun.errorMessage` y `docs/web-scraper.md` |
| `EMPTY_RESULT` | El plan no existe o el portal devolvió 0 filas | Verifica `ddlPlan`; el catálogo anterior se conserva |
| `409` | Ya hay un refresco en curso | Espera a que termine o revisa corridas `RUNNING` |
| El catálogo no se refresca solo | `SCRAPER_REFRESH_ENABLED=false` o no hay planes persistidos | Haz un primer refresco manual |

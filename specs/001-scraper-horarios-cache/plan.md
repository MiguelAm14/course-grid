# Implementation Plan: Scraper de horarios con caché

**Branch**: `001-scraper-horarios-cache` | **Date**: 2026-11-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-scraper-horarios-cache/spec.md`

## Summary

Completar US-01 sobre lo ya construido (extracción HTTP + parseo). El plan agrega
la capa que falta: persistencia transaccional del catálogo en PostgreSQL, política
de caché de 24 h con refresco automático, reintentos y clasificación de errores,
registro durable de cada corrida en `ScrapeRun`, protección del refresco manual y
endpoints de lectura del catálogo activo. El esquema Prisma actual ya contiene
todas las entidades necesarias: **no se requiere una migración nueva**.

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, `@nestjs/config`, `@nestjs/schedule` (nuevo), Prisma 7 + `@prisma/adapter-pg`, axios 1.20, cheerio 1.2.

**Storage**: PostgreSQL 17 (Docker Compose local, servicio en CI). Sin caché externa.

**Testing**: Vitest 4 + `@nestjs/testing`; e2e con `supertest` y `vitest.config.e2e.ts`.

**Target Platform**: Servidor Linux (CI/producción) y Windows para desarrollo.

**Project Type**: Web service dentro de un monorepo npm (`apps/backend`, `packages/shared`).

**Performance Goals**: refresco completo < 5 min; lectura del catálogo activo < 1 s; TTL de caché 24 h.

**Constraints**: una sola instancia del backend en el MVP (bloqueo en proceso); el portal es ASP.NET Web Forms; máximo una extracción automática cada 24 h por plan; sin Redis ni colas.

**Scale/Scope**: ~40 ofertas por plan, 1–5 planes, tráfico académico bajo; 2 endpoints de escritura/estado y 2 de lectura.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | Los request/response nuevos se declaran en `packages/shared`; sin tipos duplicados ni `any`. | **PASS** |
| II. Límites del monorepo | Persistencia, caché y scheduler viven en `apps/backend`; el frontend solo consumirá los contratos compartidos. | **PASS** |
| III. Alcance MVP y simplicidad | Se reutiliza el esquema existente, sin Redis ni locks distribuidos; el scheduler usa el paquete oficial de Nest. | **PASS** |
| IV. Datos versionados y trazables | No hay cambios de esquema; se respeta el soft delete (`isActive`/`lastSeenAt`) y `ScrapeRun` como bitácora. | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios + e2e contra PostgreSQL, lint y build en CI. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La única desviación
(guard temporal con token de administrador) queda registrada en *Complexity
Tracking* con su ruta de reemplazo en US-02.9.

## Project Structure

### Documentation (this feature)

```text
specs/001-scraper-horarios-cache/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: entidades, mapeo y transiciones
├── quickstart.md        # Fase 1: validación end-to-end
├── contracts/
│   ├── openapi.yaml     # Contrato HTTP de los endpoints
│   └── shared-types.md  # Tipos que se agregan a packages/shared
├── checklists/          # (opcional, generado por /speckit.checklist)
└── tasks.md             # Fase 2: generado por /speckit.tasks
```

### Source Code (repository root)

```text
apps/backend/
├── src/
│   ├── app.module.ts                     # registra ScheduleModule + CatalogModule
│   ├── common/
│   │   ├── with-retry.ts                 # reintentos con backoff exponencial
│   │   └── with-retry.spec.ts
│   ├── catalog/
│   │   ├── catalog.controller.ts         # GET /api/catalog/plans, /offerings
│   │   ├── catalog.service.ts            # consultas de catálogo activo
│   │   ├── catalog.module.ts
│   │   ├── catalog.service.spec.ts
│   │   └── dto/catalog-query.dto.ts
│   └── scraper/
│       ├── aspnet-form.client.ts         # se le agregan reintentos
│       ├── catalog-mapper.ts             # normalización pura (horas/días/dedupe)
│       ├── catalog-mapper.spec.ts
│       ├── catalog-persistence.service.ts# upsert + soft delete transaccional
│       ├── catalog-persistence.service.spec.ts
│       ├── scrape-run.service.ts         # ciclo de vida de ScrapeRun
│       ├── scrape-run.service.spec.ts
│       ├── scrape-scheduler.service.ts   # refresco automático cada 24 h
│       ├── scrape-scheduler.service.spec.ts
│       ├── scraper-refresh.service.ts    # orquesta scrape → validar → persistir
│       ├── scraper-refresh.service.spec.ts
│       ├── scrape-error.ts               # clasificación de errores
│       ├── scrape-error.spec.ts
│       ├── scraper.controller.ts         # refresh + status
│       ├── scraper.module.ts
│       ├── guards/scraper-admin.guard.ts
│       └── guards/scraper-admin.guard.spec.ts
├── test/
│   ├── app.e2e-spec.ts                   # existente
│   ├── fixtures/portal.fixture.ts        # HTML/doble del portal para e2e
│   ├── catalog-persistence.e2e-spec.ts  # nuevo: upsert, soft delete, vacío
│   ├── catalog-api.e2e-spec.ts           # nuevo: catálogo activo y 404
│   ├── scraper-refresh.e2e-spec.ts       # nuevo: auth, force, 409
│   └── scrape-status.e2e-spec.ts         # nuevo: estado y corridas fallidas
└── prisma/
    └── schema.prisma                     # sin cambios

packages/shared/src/
├── catalog.ts                            # contratos nuevos
├── scraper.ts                            # existente
└── index.ts                              # re-exporta catalog.ts

.github/workflows/ci.yml                  # agrega paso de e2e
docs/database.md                          # semántica de persistencia
docs/web-scraper.md                       # caché, reintentos, endpoints
```

**Structure Decision**: se mantiene la estructura NestJS existente por dominio.
`scraper/` conserva extracción + persistencia + política de refresco; `catalog/`
expone lecturas del catálogo. Los contratos nuevos se agregan a
`packages/shared` y se compilan antes de backend/frontend.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Persistencia transaccional por plan**: upsert de plan/materia/profesor/oferta,
   reemplazo de sesiones y desactivación de ofertas ausentes dentro de una sola
   transacción interactiva de Prisma.
2. **Caché basada en `ScrapeRun`**: la última corrida `SUCCESS` define
   `lastSuccessAt`; el TTL es 24 h configurable. `force=true` omite el TTL.
3. **Refresco automático con `@nestjs/schedule`**: cron horario que refresca solo
   los planes vencidos; se agrega la dependencia oficial.
4. **Reintentos en el transporte**: helper propio con backoff exponencial (3
   intentos) para timeouts, red, 5xx y 429; sin dependencias nuevas.
5. **Bloqueo de concurrencia**: `Set` en proceso por código de plan + limpieza de
   corridas `RUNNING` huérfanas (> 15 min). Limitación documentada para una sola
   instancia (MVP).
6. **Guard temporal de administrador**: token estático por variable de entorno
   con comparación timing-safe; se reemplaza por `JwtAuthGuard` en US-02.9.
7. **Guardas de seguridad del catálogo**: un scrape vacío se marca `FAILED` y no
   desactiva ofertas; solo se desactiva lo ausente tras un scrape no vacío.

## Complexity Tracking

> Se completa porque hay una desviación justificada del stack de autenticación.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Guard temporal con token de administrador para el refresco manual | FR-005 exige proteger el endpoint y US-02.9 (JWT) todavía no existe; dejarlo abierto permitiría disparar scraping sin control. | Implementar JWT ahora duplicaría el trabajo de US-02 y mezclaría alcances; dejar el endpoint abierto viola el requisito y expone el portal a abuso. Se reemplaza por `JwtAuthGuard` en US-02.9. |

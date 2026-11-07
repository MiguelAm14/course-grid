---

description: "Task list for US-01: scraper de horarios con cachÃ©"
---

# Tasks: Scraper de horarios con cachÃ©

**Input**: Design documents from `/specs/001-scraper-horarios-cache/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constituciÃ³n (Principio V) exige verificaciÃ³n antes
de cerrar y el plan define una estrategia unit + e2e. Los tests se escriben antes
de la implementaciÃ³n correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 â†’ P2 â†’ P3) para que
cada una sea implementable y verificable por separado.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (catÃ¡logo disponible), US2 (refresco manual protegido), US3 (diagnÃ³stico)
- Todas las rutas son relativas a la raÃ­z del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Contratos compartidos: `packages/shared/src/`
- Sin migraciÃ³n de Prisma en esta feature (`apps/backend/prisma/schema.prisma` no cambia)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dependencias, configuraciÃ³n y contratos que usan todas las historias.

- [x] T001 Agregar `@nestjs/schedule` a `apps/backend/package.json` y registrar `ScheduleModule.forRoot()` en `apps/backend/src/app.module.ts`.
- [x] T002 [P] Crear `apps/backend/src/scraper/scraper.config.ts` con la lectura tipada de `SCRAPER_ADMIN_TOKEN`, `SCRAPER_CACHE_TTL_HOURS` (24), `SCRAPER_REFRESH_ENABLED` (true), `SCRAPER_RETRY_ATTEMPTS` (3) y `SCRAPER_STALE_RUN_MINUTES` (15); documentarlas en `apps/backend/.env.example`.
- [x] T003 [P] Crear `packages/shared/src/catalog.ts` con los tipos de `contracts/shared-types.md` y re-exportarlos desde `packages/shared/src/index.ts`; ejecutar `npm run build:shared`.
- [x] T004 [P] Crear fixtures del portal y un doble de `AspNetFormClient` en `apps/backend/test/fixtures/portal.fixture.ts` para que los e2e nunca llamen al sitio real.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: normalizaciÃ³n, reintentos, persistencia y ciclo de vida de corridas.
**âš ï¸ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [x] T005 [P] Escribir los tests unitarios (fallando) de reintentos en `apps/backend/src/common/with-retry.spec.ts`: 3 intentos, backoff 300 ms â†’ 900 ms con jitter, reintento en timeout/red/429/5xx y **no** reintento en 4xx.
- [x] T006 Implementar `withRetry` en `apps/backend/src/common/with-retry.ts` hasta que T005 pase.
- [x] T007 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/scraper/catalog-mapper.spec.ts`: `HH:MMâ†’minutos`, `Lunesâ†’MONDAY`, dedupe por `clave+profesor+secciÃ³n` y por sesiÃ³n, y descarte de sesiones con `endMin <= startMin` o fuera de `[0,1440]`.
- [x] T008 Implementar el mapper puro en `apps/backend/src/scraper/catalog-mapper.ts` hasta que T007 pase. Reglas obligatorias: salÃ³n no vacÃ­o, solo dÃ­as del enum `Weekday`, si una oferta queda sin sesiones vÃ¡lidas se omite y `creditos = null`.
- [x] T009 Integrar `withRetry` en `AspNetFormClient.get` y `AspNetFormClient.postForm` (`apps/backend/src/scraper/aspnet-form.client.ts`) usando `SCRAPER_RETRY_ATTEMPTS`; crear `apps/backend/src/scraper/aspnet-form.client.spec.ts` para cubrir el reintento del POST y el no-reintento de 4xx.
- [x] T010 [P] Implementar `ScrapeRunService` en `apps/backend/src/scraper/scrape-run.service.ts`: `startRun(planCode, MANUAL|SCHEDULED)` que asegura el `AcademicPlan` por `code` y crea la corrida `RUNNING` devolviendo `{ runId, planId }`, `finishSuccess(runId, counts)`, `finishFailure(runId, errorCode, message)`, `latestSuccessAt(planId)` y `recoverStaleRuns(planId, olderThan)`; unit tests en `scrape-run.service.spec.ts`.
- [x] T011 Implementar `CatalogPersistenceService` en `apps/backend/src/scraper/catalog-persistence.service.ts` con una transacciÃ³n interactiva (`timeout: 30_000`, `maxWait: 5_000`) que haga upsert de `AcademicPlan` por `code`, `Subject` por `(planId, code)`, `Professor` por `name`, `CourseOffering` por `(subjectId, professorId, section)` con `isActive=true` y `lastSeenAt=now`, reemplace `ClassSession` y desactive las ofertas ausentes del plan; devolver `ScrapeRunCounts`. Unit tests con Prisma mockeado en `catalog-persistence.service.spec.ts`.
- [x] T012 [P] Escribir el e2e de persistencia en `apps/backend/test/catalog-persistence.e2e-spec.ts` contra PostgreSQL real: idempotencia tras dos corridas, reactivaciÃ³n de una oferta que reaparece, soft delete de la ausente, **scrape vacÃ­o no desactiva nada** y conteos correctos.
- [x] T013 Implementar `ScraperRefreshService` en `apps/backend/src/scraper/scraper-refresh.service.ts`: `consultar(ddlPlan)` â†’ `catalog-mapper` â†’ guardia de resultado vacÃ­o (`EMPTY_RESULT`) â†’ `CatalogPersistenceService` â†’ cierre de `ScrapeRun`; clasificar errores y loggear `runId`, plan, duraciÃ³n y conteos. Unit tests en `scraper-refresh.service.spec.ts`.
- [x] T014 Registrar `ScrapeRunService`, `CatalogPersistenceService` y `ScraperRefreshService` en `apps/backend/src/scraper/scraper.module.ts` y exportar lo que consumen otros mÃ³dulos.

**Checkpoint**: persistencia, reintentos y corridas listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - CatÃ¡logo disponible y actualizado (Priority: P1) ðŸŽ¯ MVP

**Goal**: el catÃ¡logo queda persistido, consultable y se refresca solo cada 24 h.

**Independent Test**: ejecutar un refresco y verificar `GET /api/catalog/offerings?plan=a` con datos activos, `GET /api/scraper/status` con `lastSuccessAt`, y que una segunda corrida dentro del TTL no genera una nueva `ScrapeRun`.

### Tests for User Story 1

- [ ] T015 [P] [US1] Escribir los tests unitarios (fallando) de `apps/backend/src/catalog/catalog.service.spec.ts`: solo ofertas activas, formato `HH:MM`, orden por `clave`/`secciÃ³n`/dÃ­a y conteos de planes.
- [ ] T016 [P] [US1] Escribir los tests unitarios (fallando) del scheduler en `apps/backend/src/scraper/scrape-scheduler.service.spec.ts`: solo planes vencidos, respeta `SCRAPER_REFRESH_ENABLED=false` y no falla si no hay planes.
- [ ] T017 [P] [US1] Escribir el e2e de catÃ¡logo en `apps/backend/test/catalog-api.e2e-spec.ts`: 200 con catÃ¡logo activo, 404 para plan desconocido y ausencia de ofertas inactivas.

### Implementation for User Story 1

- [ ] T018 [US1] Implementar `CatalogService` en `apps/backend/src/catalog/catalog.service.ts` hasta que T015 pase; usar `packages/shared` para la respuesta y filtrar `isActive = true`.
- [ ] T019 [US1] Implementar `CatalogController` en `apps/backend/src/catalog/catalog.controller.ts` (`GET /catalog/plans`, `GET /catalog/offerings?plan=`), `dto/catalog-query.dto.ts` y `catalog.module.ts`; registrar el mÃ³dulo en `apps/backend/src/app.module.ts`.
- [ ] T020 [US1] Implementar `ScrapeSchedulerService` en `apps/backend/src/scraper/scrape-scheduler.service.ts` con `@Cron(CronExpression.EVERY_HOUR)`: obtiene planes vencidos, refresca solo esos con `triggeredBy = SCHEDULED` y registra un `debug` si no hay planes.
- [ ] T021 [US1] Validar T016â€“T017 en verde y ejecutar `npm run test:e2e --workspace=backend`.

**Checkpoint**: US-01 MVP funcional (catÃ¡logo persistido, leÃ­do y refrescado automÃ¡ticamente).

---

## Phase 4: User Story 2 - Refresco manual protegido (Priority: P2)

**Goal**: solo un administrador puede forzar el refresco y no se ejecutan dos a la vez.

**Independent Test**: llamar `POST /api/scraper/refresh` sin token (`401`), con token (`200`), dos veces en paralelo (`409`) y con `force=true` (nueva corrida).

### Tests for User Story 2

- [ ] T022 [P] [US2] Escribir los tests unitarios (fallando) de `apps/backend/src/scraper/guards/scraper-admin.guard.spec.ts`: token vÃ¡lido, ausente, invÃ¡lido y variable de entorno no configurada (`503`).
- [ ] T023 [P] [US2] Escribir los tests unitarios (fallando) del lock por plan y la recuperaciÃ³n de corridas huÃ©rfanas en `apps/backend/src/scraper/scraper-refresh.service.spec.ts`.
- [ ] T024 [P] [US2] Escribir el e2e de autorizaciÃ³n/`force`/`409` en `apps/backend/test/scraper-refresh.e2e-spec.ts` usando el doble del portal.

### Implementation for User Story 2

- [ ] T025 [US2] Implementar `ScraperAdminGuard` en `apps/backend/src/scraper/guards/scraper-admin.guard.ts` con `Authorization: Bearer <token>`, `crypto.timingSafeEqual` y fail-closed (`503` si falta `SCRAPER_ADMIN_TOKEN`), hasta que T022 pase.
- [ ] T026 [US2] Implementar el bloqueo por plan (`Set<string>`) y la recuperaciÃ³n de corridas `RUNNING` con mÃ¡s de `SCRAPER_STALE_RUN_MINUTES` en `ScraperRefreshService`, hasta que T023 pase.
- [ ] T027 [US2] Actualizar `apps/backend/src/scraper/scraper.controller.ts`: aplicar `ScraperAdminGuard` a `POST /scraper/refresh`, aceptar `force`, devolver `ScrapeRunSummary` (o la Ãºltima corrida con `cached=true` si el TTL sigue vigente) y mapear `ALREADY_RUNNING` a `409`.
- [ ] T028 [US2] Validar T024 en verde (auth `401`/`503`, `force`, `409`).

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: User Story 3 - DiagnÃ³stico de fallos (Priority: P3)

**Goal**: toda corrida queda registrada y una falla conserva la Ãºltima versiÃ³n buena.

**Independent Test**: provocar un fallo, verificar `ScrapeRun.status = FAILED` con `errorCode`, `GET /api/scraper/status` mostrando el error y el catÃ¡logo anterior intacto.

### Tests for User Story 3

- [ ] T029 [P] [US3] Extender `apps/backend/src/scraper/scrape-run.service.spec.ts` (fallando) con `getStatus(plan)`: `lastSuccessAt`, `isStale`, `nextRefreshAt`, TTL y `lastRun`.
- [ ] T030 [P] [US3] Escribir los tests unitarios (fallando) de `apps/backend/src/scraper/scrape-error.spec.ts`: clasificaciÃ³n en `PORTAL_UNAVAILABLE`, `EMPTY_RESULT`, `PARSE_FAILED`, `PERSISTENCE_FAILED`, `ALREADY_RUNNING` y mapeo a HTTP.
- [ ] T031 [P] [US3] Escribir el e2e de fallo/estado en `apps/backend/test/scrape-status.e2e-spec.ts`: corrida `FAILED`, catÃ¡logo intacto y `GET /api/scraper/status` con el error.

### Implementation for User Story 3

- [ ] T032 [US3] Implementar `apps/backend/src/scraper/scrape-error.ts` (`ScrapeError` + `normalizeScrapeError`) y el mapeo HTTP en el controller/filtro, hasta que T030 pase.
- [ ] T033 [US3] Implementar `ScrapeRunService.getStatus(plan)` y `GET /api/scraper/status?plan=` en `apps/backend/src/scraper/scraper.controller.ts` (protegido por `ScraperAdminGuard`), hasta que T029 pase.
- [ ] T034 [US3] Asegurar en `ScraperRefreshService` que `FAILED` y `EMPTY_RESULT` guarden `errorCode`/`errorMessage` y **nunca** desactiven ofertas; completar el logging estructurado (runId, plan, trigger, duraciÃ³n, conteos, error).
- [ ] T035 [US3] Validar T031 en verde (fallo conserva catÃ¡logo, estado expone la corrida y `401` sin token).

**Checkpoint**: las tres historias funcionan y son verificables por separado.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: documentaciÃ³n, CI y validaciÃ³n final.

- [ ] T036 [P] Actualizar `docs/database.md` con la semÃ¡ntica de upsert, soft delete, conteos y la ausencia de migraciÃ³n nueva.
- [ ] T037 [P] Actualizar `docs/web-scraper.md` con cachÃ© de 24 h, reintentos, endpoints nuevos, auth temporal y manejo de scrape vacÃ­o.
- [ ] T038 [P] Actualizar `README.md` con las variables de entorno y los comandos de refresco/estado/catÃ¡logo.
- [ ] T039 Agregar el paso `npm run test:e2e --workspace=backend` a `.github/workflows/ci.yml` despuÃ©s de aplicar migraciones.
- [ ] T040 Ejecutar los 8 escenarios de `quickstart.md` y registrar el resultado en la descripciÃ³n del PR.
- [ ] T041 VerificaciÃ³n final: `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend` y `npm run build --workspace=backend`; confirmar que `apps/backend/prisma/` no tiene cambios.
- [ ] T042 [P] Actualizar la tabla de subtareas de `specs/001-scraper-horarios-cache/spec.md` y el estado en `specs/README.md` al cerrar la feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las tres historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational; no depende de US1.
- **US3 (Phase 5)**: depende de Foundational y del orquestador (T013); no depende de US1/US2.
- **Polish (Phase 6)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: usa el orquestador y las corridas; se prueba de forma independiente con el doble del portal.
- **US3 (P3)**: usa el orquestador y `ScrapeRun`; se prueba de forma independiente forzando un fallo.

### Key task dependencies

- T006 â† T005; T009 â† T006; T008 â† T007; T011 â† T008, T010; T012 â† T011.
- T013 â† T009, T011; T014 â† T013.
- T018 â† T015; T019 â† T018; T020 â† T016; T021 â† T019, T020.
- T025 â† T022; T026 â† T023; T027 â† T025, T026; T028 â† T024, T027.
- T032 â† T030; T033 â† T029; T034 â† T013; T035 â† T031, T032, T033, T034.

### Parallel Opportunities

- Setup: T002, T003 y T004 en paralelo despuÃ©s de T001.
- Foundational: T005 y T007 en paralelo; T010 en paralelo con T005â€“T009.
- US1: T015, T016 y T017 en paralelo (test-first); luego T018, T019 y T020.
- US2: T022, T023 y T024 en paralelo; luego T025â€“T027.
- US3: T029, T030 y T031 en paralelo; luego T032â€“T034.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar)
Task: "Unit tests de CatalogService en apps/backend/src/catalog/catalog.service.spec.ts"
Task: "Unit tests del scheduler en apps/backend/src/scraper/scrape-scheduler.service.spec.ts"
Task: "e2e de catÃ¡logo en apps/backend/test/catalog-api.e2e-spec.ts"

# ImplementaciÃ³n posterior
Task: "CatalogService"
Task: "CatalogController + mÃ³dulo"
Task: "ScrapeSchedulerService"
```

## Parallel Example: User Story 2

```text
Task: "Unit tests del guard en apps/backend/src/scraper/guards/scraper-admin.guard.spec.ts"
Task: "Unit tests de lock/huÃ©rfanas en apps/backend/src/scraper/scraper-refresh.service.spec.ts"
Task: "e2e de refresh en apps/backend/test/scraper-refresh.e2e-spec.ts"
```

## Parallel Example: User Story 3

```text
Task: "Unit tests de getStatus en scrape-run.service.spec.ts"
Task: "Unit tests de clasificaciÃ³n en scrape-error.spec.ts"
Task: "e2e de fallo/estado en apps/backend/test/scrape-status.e2e-spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational) â€” sin esto no hay persistencia.
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: ejecutar T021 y el escenario 1â€“5 de `quickstart.md`.
5. Desplegar/demostrar el catÃ¡logo persistido y consultable.

### Incremental Delivery

1. Setup + Foundational â†’ base lista.
2. US1 â†’ catÃ¡logo persistido y refresco automÃ¡tico (MVP).
3. US2 â†’ refresco manual seguro y sin concurrencia.
4. US3 â†’ diagnÃ³stico y conservaciÃ³n de cachÃ© ante fallos.
5. Cada historia agrega valor sin romper las anteriores.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`); el cliente del portal se
  reemplaza por el doble de T004.
- No se crea migraciÃ³n: el esquema actual ya soporta toda la feature.
- Verificar que los tests fallen antes de implementar (T005, T007, T015, T016,
  T017, T022, T023, T024, T029, T030, T031).
- Commit despuÃ©s de cada tarea o grupo lÃ³gico; usar IDs `US-01.x` en el mensaje
  cuando aplique.
- Al cerrar, actualizar el estado de la spec y las subtareas heredadas (T042).

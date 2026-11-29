---
description: "Task list for US-06: guardado de horarios favoritos"
---

# Tasks: Guardado de horarios favoritos

**Input**: Design documents from `/specs/006-horarios-favoritos/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar. Los tests se escriben antes de la implementación correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 → P2 → P3). No hay
migración de Prisma (`SavedSchedule` y `SavedScheduleItem` ya existen).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (guardar), US2 (consultar "Mis Horarios"), US3 (eliminar)
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Frontend: `apps/frontend/src/`
- Contratos compartidos: `packages/shared/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: contratos que usan las tres historias.

- [X] T001 [P] Crear `packages/shared/src/saved-schedules.ts` con `SaveScheduleRequest`, `SavedScheduleResponse` y `SavedScheduleSection` (reutilizando `CourseSession` de `scraper.ts`) según `contracts/shared-types.md`; re-exportarlos desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: servicio y controlador de guardado, con wiring del módulo.
**⚠️ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [X] T002 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/saved-schedules/saved-schedules.service.spec.ts` con Prisma mockeado: `save(userId, dto)` valida `name`/`offeringIds` no vacíos (`BadRequestException`), `offeringId` inexistente (`NotFoundException`), crea `SavedSchedule` + `SavedScheduleItem` en transacción, `409` con duplicado (mismo conjunto de `offeringId`, distinto orden); `list(userId)` reconstruye `sections` con `isActive` y ordena por `createdAt` desc; `remove(userId, id)` borra el propio y lanza `NotFoundException` si es ajeno/inexistente; las consultas siempre filtran por `userId`.
- [X] T003 Implementar `apps/backend/src/saved-schedules/saved-schedules.service.ts` hasta que T002 pase; reutilizar un helper compartido de tiempo (`apps/backend/src/common/time.ts` con `formatMinutes` y las etiquetas de día) para formatear `horarios`.
- [X] T004 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/saved-schedules/saved-schedules.controller.spec.ts`: `POST /saved-schedules` devuelve `201` con `SavedScheduleResponse`, valida `name`/`offeringIds` (`400`), `GET` devuelve la lista, `DELETE /:id` devuelve `204`, mapea `NotFoundException` a `404` y `ConflictException` a `409`, y aplica `JwtAuthGuard`.
- [X] T005 Implementar `apps/backend/src/saved-schedules/saved-schedules.controller.ts` (`POST/GET/DELETE`), el DTO `apps/backend/src/saved-schedules/dto/save-schedule.dto.ts` (`name`, `offeringIds`), crear `apps/backend/src/saved-schedules/saved-schedules.module.ts` (importa `AuthModule`, usa `JwtAuthGuard` + `CurrentUser`) y registrar `SavedSchedulesModule` en `apps/backend/src/app.module.ts`.
- [X] T006 Validar T002–T005 en verde: `npm test --workspace=backend`.

**Checkpoint**: guardado, listado y eliminación listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - Guardar una combinación (Priority: P1) 🎯 MVP

**Goal**: el alumno guarda una combinación generada y la recupera en sesiones posteriores.

**Independent Test**: guardar una combinación, recargar y verificar que sigue disponible.

### Tests for User Story 1

- [X] T007 [P] [US1] Escribir el e2e en `apps/backend/test/saved-schedules.e2e-spec.ts`: sembrar catálogo (plan + materias + profesores + ofertas + sesiones) y dos usuarios; guardar con el usuario A crea `SavedSchedule` + items; guardar el mismo conjunto devuelve `409`; `401` sin sesión; `404` con `offeringId` inexistente; el usuario B no ve el horario de A.
- [X] T008 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/pages/SchedulesPage.test.tsx`: el botón "Guardar" de una combinación llama a `POST /saved-schedules` con `{ name, offeringIds }`.

### Implementation for User Story 1

- [X] T009 [US1] Implementar el guardado en `apps/frontend/src/pages/SchedulesPage.tsx`: un campo de nombre y un botón "Guardar" por combinación que persiste vía `POST /saved-schedules` (con confirmación/estado de éxito o error), hasta que T008 pase.
- [X] T010 [US1] Validar T007–T009 en verde: `npm run test:e2e --workspace=backend`, `npm test --workspace=frontend` y los escenarios 1 y 2 de `quickstart.md`.

**Checkpoint**: guardado funcional y persistente.

---

## Phase 4: User Story 2 - Consultar "Mis Horarios" (Priority: P2)

**Goal**: el alumno ve todos sus horarios guardados con sus materias y sesiones.

**Independent Test**: guardar dos combinaciones y verificar que ambas aparecen en "Mis Horarios".

### Tests for User Story 2

- [X] T011 [P] [US2] Extender `apps/backend/test/saved-schedules.e2e-spec.ts`: dos horarios guardados aparecen en `GET`; lista vacía devuelve `[]`; una oferta desactivada se lista con `isActive: false` y el resto del horario intacto.
- [X] T012 [P] [US2] Escribir los tests (fallando) de `apps/frontend/src/pages/SavedSchedulesPage.test.tsx`: renderiza la lista de horarios guardados y el estado vacío.

### Implementation for User Story 2

- [X] T013 [US2] Implementar `apps/frontend/src/pages/SavedSchedulesPage.tsx` (lista "Mis Horarios" con cuadrícula semanal por horario), la ruta `/saved-schedules` con `ProtectedRoute` en `apps/frontend/src/App.tsx` y el enlace "Mis Horarios" en `apps/frontend/src/pages/HomePage.tsx`, hasta que T012 pase.
- [X] T014 [US2] Validar T011–T013 en verde y los escenarios 3 y 6 de `quickstart.md`.

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: User Story 3 - Eliminar un horario guardado (Priority: P3)

**Goal**: el alumno elimina horarios que ya no necesita.

**Independent Test**: eliminar un horario y verificar que desaparece y no se puede recuperar.

### Tests for User Story 3

- [ ] T015 [P] [US3] Extender `apps/backend/test/saved-schedules.e2e-spec.ts`: eliminar el propio devuelve `204` y lo quita de `GET`; eliminar un horario ajeno o inexistente devuelve `404`; el resto de horarios permanece.
- [ ] T016 [P] [US3] Extender `apps/frontend/src/pages/SavedSchedulesPage.test.tsx`: el botón "Eliminar" llama a `DELETE /saved-schedules/:id` y quita el horario de la lista.

### Implementation for User Story 3

- [ ] T017 [US3] Implementar la eliminación en `apps/frontend/src/pages/SavedSchedulesPage.tsx` vía `DELETE /saved-schedules/:id` (actualización optimista), hasta que T016 pase. Validar T015–T016 en verde y el escenario 4 de `quickstart.md`.

**Checkpoint**: US1 + US2 + US3 funcionan de forma independiente.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: documentación y validación final.

- [ ] T018 [P] Actualizar `docs/database.md`: confirmar la semántica de `SavedSchedule`/`SavedScheduleItem` (`onDelete: Restrict` en la oferta, cascada de items, deduplicación sin firma) y marcar la fila de trazabilidad `US-06.1` como **Done**.
- [ ] T019 [P] Actualizar la tabla de subtareas de `specs/006-horarios-favoritos/spec.md` (US-06.1, US-06.2) y el estado en `specs/README.md` al cerrar la feature.
- [ ] T020 Ejecutar los escenarios de `quickstart.md` y la verificación final: `npm run build:shared`, `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend`, `npm run build --workspace=backend`, `npm run lint --workspace=frontend`, `npm test --workspace=frontend`, `npm run build --workspace=frontend`; confirmar que `apps/backend/prisma/` no tiene cambios.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las tres historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational; no depende de US1.
- **US3 (Phase 5)**: depende de Foundational (y de US2 para la UI).
- **Polish (Phase 6)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: reutiliza el servicio de Foundational; se prueba con datos sembrados.
- **US3 (P3)**: reutiliza `remove` del servicio y extiende la UI de US2.

### Key task dependencies

- T003 ← T001; T005 ← T002, T003; T006 ← T005.
- T007 ← T005; T009 ← T001, T008; T010 ← T007, T009.
- T011 ← T005; T012 ← T001, T013; T013 ← T001; T014 ← T011, T013.
- T016 ← T013, T015; T017 ← T016.

### Parallel Opportunities

- Setup: T001.
- Foundational: T002 y T004 en paralelo (test-first); luego T003 y T005.
- US1: T007 y T008 en paralelo; luego T009.
- US2: T011 y T012 en paralelo; luego T013.
- US3: T015 y T016 en paralelo; luego T017.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar)
Task: "e2e de guardado en apps/backend/test/saved-schedules.e2e-spec.ts"
Task: "Tests del botón Guardar en SchedulesPage.test.tsx"

# Implementación posterior
Task: "Botón Guardar + nombre en SchedulesPage"
```

## Parallel Example: User Story 2

```text
Task: "e2e de listado/estado vacío (extender saved-schedules.e2e-spec.ts)"
Task: "Tests de SavedSchedulesPage"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational).
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: T010 y escenarios 1–2 de `quickstart.md`.
5. Demostrar guardado persistente.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → guardar combinaciones (MVP).
3. US2 → consultar "Mis Horarios".
4. US3 → eliminar horarios.
5. Polish → documentación y verificación final.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`) y siembran catálogo y usuarios; no llaman a Google.
- Verificar que los tests fallen antes de implementar (T002, T004, T007, T008, T011, T012, T015, T016).
- Commit después de cada tarea o grupo lógico; usar IDs `US-06.x` en el mensaje cuando aplique.
- No hay migración: `SavedSchedule`/`SavedScheduleItem` ya soportan toda la feature.
- Al cerrar, actualizar la spec y `specs/README.md` (T019).

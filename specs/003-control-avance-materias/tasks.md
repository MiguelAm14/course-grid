---
description: "Task list for US-03: control visual de avance de materias"
---

# Tasks: Control visual de avance de materias

**Input**: Design documents from `/specs/003-control-avance-materias/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar. Los tests se escriben antes de la implementación correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 → P2). No hay
migración de Prisma en esta feature (`ApprovedSubject` ya existe).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (marcar/desmarcar), US2 (visualizar retícula)
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Frontend: `apps/frontend/src/`
- Contratos compartidos: `packages/shared/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: contratos y DTO que usan las dos historias.

- [X] T001 [P] Crear `packages/shared/src/progress.ts` con `ProgressSubject`, `ProgressResponse`, `UpdateApprovalRequest` y `ApprovalResponse` según `contracts/shared-types.md`; re-exportarlos desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.
- [X] T002 [P] Crear `apps/backend/src/progress/dto/update-approval.dto.ts` con `approved!: boolean` (DTO simple, sin decoradores; el controlador valida el tipo).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: servicio y controlador de avance, con wiring del módulo.
**⚠️ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [X] T003 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/progress/progress.service.spec.ts` con Prisma mockeado: `listSubjects(planCode, userId)` proyecta `ProgressSubject[]` con `approved` correcto y orden por `clave`; `setApproval(subjectId, userId, true)` hace upsert por `userId_subjectId` y es idempotente; `setApproval(..., false)` hace `deleteMany` y es idempotente; `subjectId` inexistente lanza `NotFoundException`; las consultas siempre filtran por `userId`.
- [X] T004 Implementar `apps/backend/src/progress/progress.service.ts` hasta que T003 pase.
- [X] T005 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/progress/progress.controller.spec.ts`: `GET /progress/subjects` requiere `plan` (`400` si falta), `PUT /progress/subjects/:subjectId/approval` valida `approved` booleano (`400` si no), mapea `NotFoundException` a `404`, devuelve `ApprovalResponse` y aplica `JwtAuthGuard`.
- [X] T006 Implementar `apps/backend/src/progress/progress.controller.ts` (`GET /progress/subjects`, `PUT /progress/subjects/:subjectId/approval` con `ParseUUIDPipe`), crear `apps/backend/src/progress/progress.module.ts` (importa `AuthModule`, usa `JwtAuthGuard` + `CurrentUser`) y registrar `ProgressModule` en `apps/backend/src/app.module.ts`.
- [X] T007 Validar T003–T006 en verde: `npm test --workspace=backend`.

**Checkpoint**: servicio y controlador listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - Marcar materias aprobadas (Priority: P1) 🎯 MVP

**Goal**: el alumno autenticado marca/desmarca materias y el cambio persiste.

**Independent Test**: marcar una materia, recargar y verificar que sigue marcada;
repetir la marca y confirmar que no se duplica.

### Tests for User Story 1

- [X] T008 [P] [US1] Escribir el e2e en `apps/backend/test/progress.e2e-spec.ts`: sembrar catálogo (plan + materias) y dos usuarios; marcar con el usuario A crea una fila; doble marca no duplica; desmarcar la elimina; el usuario B ve `approved: false` y no puede alterar el avance de A; `401` sin sesión; `404` con `subjectId` inexistente.
- [X] T009 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/pages/ProgressPage.test.tsx`: renderiza la lista de materias y, al activar el toggle, llama a `PUT /progress/subjects/:id/approval` con `{ approved }`.

### Implementation for User Story 1

- [X] T010 [US1] Implementar `apps/frontend/src/pages/ProgressPage.tsx`: obtiene el primer plan con `GET /catalog/plans`, carga `GET /progress/subjects?plan=`, muestra cada materia con un toggle y persiste el cambio con `PUT .../approval` (actualización optimista), hasta que T009 pase.
- [X] T011 [US1] Agregar la ruta `/progress` con `ProtectedRoute` en `apps/frontend/src/App.tsx` y el enlace "Mi avance" en `apps/frontend/src/pages/HomePage.tsx` cuando hay sesión.
- [X] T012 [US1] Validar T008–T011 en verde: `npm run test:e2e --workspace=backend`, `npm test --workspace=frontend` y los escenarios 2–5 de `quickstart.md`.

**Checkpoint**: marcar/desmarcar funcional y persistente.

---

## Phase 4: User Story 2 - Visualizar la retícula (Priority: P2)

**Goal**: el alumno ve todas las materias de su plan con su estado (aprobada o pendiente).

**Independent Test**: abrir la vista de avance y verificar que se listan todas las
materias del plan y que ambos estados se distinguen visualmente.

### Tests for User Story 2

- [X] T013 [P] [US2] Extender `apps/backend/src/progress/progress.service.spec.ts` y `apps/backend/test/progress.e2e-spec.ts`: un plan sin materias devuelve `subjects: []`; la lista incluye materias aprobadas y pendientes; el orden es determinista por `clave`.

### Implementation for User Story 2

- [X] T014 [US2] Añadir la distinción visual en `apps/frontend/src/pages/ProgressPage.tsx` y `apps/frontend/src/App.css` (estado aprobado vs pendiente) y el estado vacío.
- [X] T015 [US2] Validar T013–T014 en verde y los escenarios 1, 6 y 7 de `quickstart.md`.

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: documentación y validación final.

- [ ] T016 [P] Actualizar `docs/database.md`: confirmar la semántica de `ApprovedSubject` (clave compuesta, idempotencia, aislamiento) y marcar la fila de trazabilidad `US-03.2` como **Done**.
- [ ] T017 [P] Actualizar la tabla de subtareas de `specs/003-control-avance-materias/spec.md` (US-03.1, US-03.2) y el estado en `specs/README.md` al cerrar la feature.
- [ ] T018 Ejecutar los escenarios de `quickstart.md` y la verificación final: `npm run build:shared`, `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend`, `npm run build --workspace=backend`, `npm run lint --workspace=frontend`, `npm test --workspace=frontend`, `npm run build --workspace=frontend`; confirmar que `apps/backend/prisma/` no tiene cambios.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las dos historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational; no depende de US1.
- **Polish (Phase 5)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: reutiliza el servicio de Foundational; se prueba con datos sembrados.

### Key task dependencies

- T004 ← T003; T006 ← T004, T005; T007 ← T006.
- T008 ← T006; T010 ← T003(T001), T009; T011 ← T010; T012 ← T008, T011.
- T014 ← T010; T015 ← T013, T014.

### Parallel Opportunities

- Setup: T001 y T002 en paralelo.
- Foundational: T003 y T005 en paralelo (test-first); luego T004 y T006.
- US1: T008 y T009 en paralelo; luego T010 y T011.
- US2: T013 (tests) y T014 (UI) pueden avanzar en paralelo.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar)
Task: "e2e de avance en apps/backend/test/progress.e2e-spec.ts"
Task: "Tests de ProgressPage en apps/frontend/src/pages/ProgressPage.test.tsx"

# Implementación posterior
Task: "ProgressPage (lista + toggle)"
Task: "Ruta /progress + enlace en HomePage"
```

## Parallel Example: User Story 2

```text
Task: "Extender service.spec y progress.e2e-spec (lista/orden/vacío)"
Task: "Distinción visual aprobado/pendiente en ProgressPage + App.css"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational).
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: T012 y escenarios 2–5 de `quickstart.md`.
5. Demostrar marcado/desmarcado persistente.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → marcar/desmarcar persistente (MVP).
3. US2 → retícula completa con distinción visual.
4. Polish → documentación y verificación final.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`) y siembran catálogo y usuarios; no llaman a Google.
- Verificar que los tests fallen antes de implementar (T003, T005, T008, T009, T013).
- Commit después de cada tarea o grupo lógico; usar IDs `US-03.x` en el mensaje cuando aplique.
- No hay migración: el esquema actual (`ApprovedSubject`) ya soporta toda la feature.
- Al cerrar, actualizar la spec y `specs/README.md` (T017).

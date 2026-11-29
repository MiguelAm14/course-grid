---
description: "Task list for US-04: filtros y preferencias de horario"
---

# Tasks: Filtros y preferencias de horario

**Input**: Design documents from `/specs/004-filtros-preferencias/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar. Los tests se escriben antes de la implementación correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 → P2 → P3). No hay
migración de Prisma en esta feature (`SubjectSelection`, `ProfessorExclusion` y
`User.preferredShift` ya existen).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (selección de materias), US2 (exclusión de profesores), US3 (turno)
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Frontend: `apps/frontend/src/`
- Contratos compartidos: `packages/shared/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: contratos que usan las tres historias.

- [X] T001 [P] Crear `packages/shared/src/preferences.ts` con `ProfessorRef`, `SubjectSearchResult`, `SubjectSearchResponse`, `SelectedSubject`, `SubjectExclusions`, `PreferencesResponse`, `SelectionResponse`, `ExclusionResponse` y `ShiftPayload` (reutilizando `Shift` de `auth.ts`) según `contracts/shared-types.md`; re-exportarlos desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: servicio y controlador de preferencias, búsqueda de materias y wiring del módulo.
**⚠️ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [X] T002 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/preferences/preferences.service.spec.ts` con Prisma mockeado: `getPreferences(userId)` proyecta `PreferencesResponse` con `selectedSubjects`, `exclusions` agrupadas por materia y `shift`; `addSelection(subjectId, userId)` hace upsert por `userId_subjectId` y es idempotente; `removeSelection(...)` hace `deleteMany` y es idempotente; `addExclusion(subjectId, professorId, userId)` hace upsert por la clave compuesta; `removeExclusion(...)` hace `deleteMany`; `setShift(userId, shift)` actualiza `preferredShift`; `subjectId`/`professorId` inexistentes lanzan `NotFoundException`; las consultas siempre filtran por `userId`.
- [X] T003 Implementar `apps/backend/src/preferences/preferences.service.ts` hasta que T002 pase.
- [X] T004 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/preferences/preferences.controller.spec.ts`: `GET /preferences` devuelve `PreferencesResponse`; `PUT /preferences/subjects/:subjectId` valida `subjectId` y devuelve `SelectionResponse`; `DELETE ...` devuelve `204`; `PUT .../exclusions/:professorId` y `DELETE ...` validan ambos ids; `PUT /preferences/shift` valida `shift` (`400` si no es `MORNING`/`AFTERNOON`/`ANY`); mapea `NotFoundException` a `404` y aplica `JwtAuthGuard`.
- [X] T005 Implementar `apps/backend/src/preferences/preferences.controller.ts` (con `ParseUUIDPipe`) y el DTO `apps/backend/src/preferences/dto/update-shift.dto.ts`; crear `apps/backend/src/preferences/preferences.module.ts` (importa `AuthModule`, usa `JwtAuthGuard` + `CurrentUser`) y registrar `PreferencesModule` en `apps/backend/src/app.module.ts`.
- [X] T006 [P] Escribir los tests unitarios (fallando) de `catalog.service.spec.ts` para `searchSubjects(planCode, q)`: filtra por `plan` y por `q` (clave o nombre, insensible a mayúsculas), ordena por `clave`, incluye los profesores de las ofertas activas y rechaza `plan` en blanco con `BadRequestException`.
- [X] T007 Implementar `searchSubjects` en `apps/backend/src/catalog/catalog.service.ts` y `GET /catalog/subjects` en `apps/backend/src/catalog/catalog.controller.ts` (`@Query('plan')`, `@Query('q')`), hasta que T006 pase.
- [X] T008 Validar T002–T007 en verde: `npm test --workspace=backend`.

**Checkpoint**: servicio, controlador y búsqueda listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - Seleccionar materias del próximo semestre (Priority: P1) 🎯 MVP

**Goal**: el alumno busca materias y las agrega/quita de su carrito de forma persistente.

**Independent Test**: agregar materias al carrito, recargar y verificar que se
conservan; repetir el agregado y confirmar que no se duplica.

### Tests for User Story 1

- [X] T009 [P] [US1] Escribir el e2e en `apps/backend/test/preferences.e2e-spec.ts`: sembrar catálogo (plan + materias + profesores) y dos usuarios; agregar con el usuario A crea una fila; doble agregado no duplica; quitar la elimina; el usuario B ve su carrito vacío y no puede alterar el de A; `401` sin sesión; `404` con `subjectId` inexistente.
- [X] T010 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/pages/PreferencesPage.test.tsx`: busca materias (`GET /catalog/subjects`) y, al agregar/quitar, llama a `PUT`/`DELETE /preferences/subjects/:id`.

### Implementation for User Story 1

- [X] T011 [US1] Implementar `apps/frontend/src/pages/PreferencesPage.tsx`: cargar `GET /preferences`, buscar con `GET /catalog/subjects?plan=&q=`, mostrar el carrito con agregar/quitar (actualización optimista) vía `PUT`/`DELETE .../subjects/:id`, hasta que T010 pase.
- [X] T012 [US1] Agregar la ruta `/preferences` con `ProtectedRoute` en `apps/frontend/src/App.tsx` y el enlace "Preferencias" en `apps/frontend/src/pages/HomePage.tsx` cuando hay sesión.
- [X] T013 [US1] Validar T009–T012 en verde: `npm run test:e2e --workspace=backend`, `npm test --workspace=frontend` y los escenarios 1–5 de `quickstart.md`.

**Checkpoint**: selección de materias funcional y persistente.

---

## Phase 4: User Story 2 - Excluir profesores (Priority: P2)

**Goal**: el alumno descarta profesores específicos de una materia seleccionada.

**Independent Test**: excluir un profesor de una materia, recargar y verificar que
la exclusión persiste; volver a habilitarlo y confirmar que desaparece.

### Tests for User Story 2

- [X] T014 [P] [US2] Extender `apps/backend/test/preferences.e2e-spec.ts`: excluir con el usuario A crea una fila; doble exclusión no duplica; habilitar la elimina; el usuario B no puede alterar las exclusiones de A; `404` con `professorId` inexistente.
- [X] T015 [P] [US2] Extender `apps/frontend/src/pages/PreferencesPage.test.tsx`: renderiza la lista de profesores de una materia seleccionada y, al excluir/habilitar, llama a `PUT`/`DELETE .../exclusions/:professorId`.

### Implementation for User Story 2

- [X] T016 [US2] Implementar la sección de exclusiones en `apps/frontend/src/pages/PreferencesPage.tsx`: por materia seleccionada, listar sus profesores con un control de exclusión que persiste vía `PUT`/`DELETE .../exclusions/:professorId` (actualización optimista), hasta que T015 pase.
- [X] T017 [US2] Validar T014–T016 en verde y los escenarios 5–6 de `quickstart.md`.

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: User Story 3 - Preferencia de turno (Priority: P3)

**Goal**: el alumno indica si prefiere mañana, tarde o sin restricción.

**Independent Test**: configurar un turno, recargar y verificar que persiste y que
`GET /preferences` lo devuelve.

### Tests for User Story 3

- [ ] T018 [P] [US3] Extender `apps/backend/test/preferences.e2e-spec.ts`: `GET /preferences` devuelve `shift: ANY` por defecto; `PUT /preferences/shift` persiste `MORNING`/`AFTERNOON`; `400` con `shift` inválido; el usuario B no puede cambiar el turno de A.
- [ ] T019 [P] [US3] Extender `apps/frontend/src/pages/PreferencesPage.test.tsx`: renderiza el selector de turno y, al cambiarlo, llama a `PUT /preferences/shift` con `{ shift }`.

### Implementation for User Story 3

- [ ] T020 [US3] Implementar el selector de turno (Sin preferencia / Solo mañana / Solo tarde) en `apps/frontend/src/pages/PreferencesPage.tsx` y su persistencia vía `PUT /preferences/shift`, hasta que T019 pase.
- [ ] T021 [US3] Validar T018–T020 en verde y el escenario 7 de `quickstart.md`.

**Checkpoint**: US1 + US2 + US3 funcionan de forma independiente.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: documentación y validación final.

- [ ] T022 [P] Actualizar `docs/database.md`: confirmar la semántica de `SubjectSelection`, `ProfessorExclusion` y `User.preferredShift` (claves únicas, idempotencia, aislamiento) y marcar la fila de trazabilidad `US-04.2` como **Done**.
- [ ] T023 [P] Actualizar la tabla de subtareas de `specs/004-filtros-preferencias/spec.md` (US-04.1, US-04.2) y el estado en `specs/README.md` al cerrar la feature.
- [ ] T024 Ejecutar los escenarios de `quickstart.md` y la verificación final: `npm run build:shared`, `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend`, `npm run build --workspace=backend`, `npm run lint --workspace=frontend`, `npm test --workspace=frontend`, `npm run build --workspace=frontend`; confirmar que `apps/backend/prisma/` no tiene cambios.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las tres historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational; no depende de US1.
- **US3 (Phase 5)**: depende de Foundational; no depende de US1/US2.
- **Polish (Phase 6)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: reutiliza el servicio de Foundational; se prueba con datos sembrados.
- **US3 (P3)**: reutiliza `User.preferredShift` y el servicio de Foundational.

### Key task dependencies

- T003 ← T001; T005 ← T002, T003; T008 ← T005, T007.
- T009 ← T005; T011 ← T001, T010; T012 ← T011; T013 ← T009, T012.
- T016 ← T011, T014; T017 ← T014, T016.
- T020 ← T011, T019; T021 ← T018, T020.

### Parallel Opportunities

- Setup: T001.
- Foundational: T002, T004 y T006 en paralelo (test-first); luego T003, T005 y T007.
- US1: T009 y T010 en paralelo; luego T011 y T012.
- US2: T014 y T015 en paralelo; luego T016.
- US3: T018 y T019 en paralelo; luego T020.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar)
Task: "e2e de preferencias en apps/backend/test/preferences.e2e-spec.ts"
Task: "Tests de PreferencesPage en apps/frontend/src/pages/PreferencesPage.test.tsx"

# Implementación posterior
Task: "PreferencesPage (búsqueda + carrito + agregar/quitar)"
Task: "Ruta /preferences + enlace en HomePage"
```

## Parallel Example: User Story 2

```text
Task: "e2e de exclusiones (extender preferences.e2e-spec.ts)"
Task: "Tests de exclusión en PreferencesPage.test.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational).
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: T013 y escenarios 1–5 de `quickstart.md`.
5. Demostrar búsqueda + carrito persistente.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → búsqueda y carrito persistente (MVP).
3. US2 → exclusiones por materia.
4. US3 → preferencia global de turno.
5. Polish → documentación y verificación final.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`) y siembran catálogo y usuarios; no llaman a Google.
- Verificar que los tests fallen antes de implementar (T002, T004, T006, T009, T010, T014, T015, T018, T019).
- Commit después de cada tarea o grupo lógico; usar IDs `US-04.x` en el mensaje cuando aplique.
- No hay migración: el esquema actual ya soporta toda la feature.
- Al cerrar, actualizar la spec y `specs/README.md` (T023).

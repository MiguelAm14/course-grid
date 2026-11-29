---
description: "Task list for US-05: algoritmo de generación sin empalmes"
---

# Tasks: Algoritmo de generación sin empalmes

**Input**: Design documents from `/specs/005-algoritmo-sin-empalmes/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar y el motor es el núcleo del producto. Los tests se escriben antes de la
implementación correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 → P2 → P3). No hay
migración de Prisma: la generación lee `SubjectSelection`, `ProfessorExclusion`,
`User.preferredShift` y el catálogo activo.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (combinaciones), US2 (filtros), US3 (explicar vacíos)
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Frontend: `apps/frontend/src/`
- Contratos compartidos: `packages/shared/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: contratos que usan las tres historias.

- [ ] T001 [P] Crear `packages/shared/src/schedules.ts` con `ScheduleSection`, `ScheduleCombination`, `GenerateSchedulesRequest` y `ScheduleGenerationResponse` (reutilizando `CourseSession` de `scraper.ts`) según `contracts/shared-types.md`; re-exportarlos desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: motor de empalmes (funciones puras), servicio y controlador.
**⚠️ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [ ] T002 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/schedules/schedule-engine.spec.ts`: `overlaps` (mismo día e intersección, mismo día disjunto, día distinto, frontera medio abierta `[start, end)`), `applyShift` (corte `720`: mañana = `startMin < 720`, tarde = `startMin >= 720`, `ANY` sin filtro), `applyExclusions` y `generateCombinations` (una sección por materia, sin empalmes, determinismo, lista vacía).
- [ ] T003 Implementar `apps/backend/src/schedules/schedule-engine.ts` (funciones puras) hasta que T002 pase; incluir `SHIFT_CUTOFF_MINUTES = 720` y orden determinista por `clave`/`seccion`/`profesor`.
- [ ] T004 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/schedules/schedules.service.spec.ts` con Prisma mockeado: lee preferencias y ofertas activas (`isActive: true`), proyecta `ScheduleSection` con `horarios` formateados, selección vacía lanza `BadRequestException`, `limit` inválido (`<= 0`) se rechaza, materia sin ofertas activas devuelve `emptyReason` y no omite la materia, y sin combinaciones devuelve `emptyReason` de condiciones estrictas.
- [ ] T005 Implementar `apps/backend/src/schedules/schedules.service.ts` hasta que T004 pase; consumir `PreferencesService` (o las queries equivalentes) para la selección/exclusiones/turno.
- [ ] T006 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/schedules/schedules.controller.spec.ts`: `POST /schedules/generate` devuelve `ScheduleGenerationResponse`, valida `limit` (`400`), mapea `BadRequestException` a `400` y aplica `JwtAuthGuard`.
- [ ] T007 Implementar `apps/backend/src/schedules/schedules.controller.ts` (`POST /schedules/generate` con `@Body()` opcional), el DTO `apps/backend/src/schedules/dto/generate-schedules.dto.ts` (`limit?: number`), crear `apps/backend/src/schedules/schedules.module.ts` (importa `AuthModule`, usa `JwtAuthGuard` + `CurrentUser`) y registrar `SchedulesModule` en `apps/backend/src/app.module.ts`.
- [ ] T008 Validar T002–T007 en verde: `npm test --workspace=backend`.

**Checkpoint**: motor, servicio y controlador listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - Generar combinaciones sin empalmes (Priority: P1) 🎯 MVP

**Goal**: el alumno obtiene todas las combinaciones válidas (una sección por materia, sin empalmes).

**Independent Test**: con materias seleccionadas con varias secciones, generar y
verificar que cada combinación tiene una sección por materia y ninguna se cruza en
día/hora.

### Tests for User Story 1

- [ ] T009 [P] [US1] Escribir el e2e en `apps/backend/test/schedules.e2e-spec.ts`: sembrar catálogo (plan + materias + profesores + ofertas + sesiones) y un usuario con selección; generar devuelve combinaciones, cada una con una sección por materia, sin empalmes y en orden determinista; dos generaciones devuelven el mismo conjunto.
- [ ] T010 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/pages/SchedulesPage.test.tsx`: llama a `POST /schedules/generate` y renderiza las combinaciones (secciones con día/hora/profesor/salón).

### Implementation for User Story 1

- [ ] T011 [US1] Implementar `apps/frontend/src/pages/SchedulesPage.tsx`: botón "Generar horarios", carga `POST /schedules/generate` y lista cada combinación con sus secciones, hasta que T010 pase.
- [ ] T012 [US1] Agregar la ruta `/schedules` con `ProtectedRoute` en `apps/frontend/src/App.tsx` y el enlace "Horarios" en `apps/frontend/src/pages/HomePage.tsx` cuando hay sesión.
- [ ] T013 [US1] Validar T009–T012 en verde: `npm run test:e2e --workspace=backend`, `npm test --workspace=frontend` y los escenarios 1, 2 y 4 de `quickstart.md`.

**Checkpoint**: generación funcional y determinista.

---

## Phase 4: User Story 2 - Aplicar filtros del alumno (Priority: P2)

**Goal**: las combinaciones respetan exclusiones de profesores y preferencia de turno.

**Independent Test**: generar con exclusiones y turno y verificar que ninguna
combinación contiene secciones excluidas ni fuera del turno.

### Tests for User Story 2

- [ ] T014 [P] [US2] Extender `apps/backend/test/schedules.e2e-spec.ts`: con un profesor excluido y turno configurado, ninguna combinación incluye sus secciones ni secciones fuera del turno; las ofertas `isActive: false` se ignoran.

### Implementation for User Story 2

- [ ] T015 [US2] Verificar que el motor (T003) aplica exclusiones/turno y que el e2e de filtros está en verde; no se requiere UI nueva (los filtros se aplican en el backend). Validar T014 en verde y el escenario 3 de `quickstart.md`.

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: User Story 3 - Explicar la ausencia de resultados (Priority: P3)

**Goal**: cuando no hay combinaciones, el alumno entiende por qué y puede ajustar filtros.

**Independent Test**: condiciones imposibles → resultado vacío con mensaje claro y accionable.

### Tests for User Story 3

- [ ] T016 [P] [US3] Extender `apps/backend/test/schedules.e2e-spec.ts`: materia sin ofertas activas y condiciones sin combinaciones devuelven `combinations: []` con `emptyReason` explicativo; selección vacía devuelve `400`.
- [ ] T017 [P] [US3] Extender `apps/frontend/src/pages/SchedulesPage.test.tsx`: cuando la respuesta trae `emptyReason`, la página muestra el mensaje y permite volver a generar.

### Implementation for User Story 3

- [ ] T018 [US3] Implementar el estado vacío en `apps/frontend/src/pages/SchedulesPage.tsx` (mostrar `emptyReason` y mantener el botón de generar), hasta que T017 pase. Validar T016–T017 en verde y el escenario 6 de `quickstart.md`.

**Checkpoint**: US1 + US2 + US3 funcionan de forma independiente.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: documentación y validación final.

- [ ] T019 [P] Actualizar `docs/database.md`: confirmar que no hay migración y documentar la semántica del motor (empalme medio abierto, corte de turno `720`, determinismo) y marcar la fila de trazabilidad `US-05.2` como **Done**.
- [ ] T020 [P] Actualizar la tabla de subtareas de `specs/005-algoritmo-sin-empalmes/spec.md` (US-05.1, US-05.2) y el estado en `specs/README.md` al cerrar la feature.
- [ ] T021 Ejecutar los escenarios de `quickstart.md` y la verificación final: `npm run build:shared`, `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend`, `npm run build --workspace=backend`, `npm run lint --workspace=frontend`, `npm test --workspace=frontend`, `npm run build --workspace=frontend`; confirmar que `apps/backend/prisma/` no tiene cambios.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las tres historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational; no depende de US1.
- **US3 (Phase 5)**: depende de Foundational (y de US1 para la UI).
- **Polish (Phase 6)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: reutiliza el motor de Foundational (filtros ya implementados en T003).
- **US3 (P3)**: reutiliza el resultado vacío del servicio y extiende la UI de US1.

### Key task dependencies

- T003 ← T001; T005 ← T002, T003; T007 ← T004, T005; T008 ← T007.
- T009 ← T007; T011 ← T001, T010; T012 ← T011; T013 ← T009, T012.
- T014 ← T007; T015 ← T014.
- T016 ← T007; T017 ← T011, T016; T018 ← T017.

### Parallel Opportunities

- Setup: T001.
- Foundational: T002, T004 y T006 en paralelo (test-first); luego T003, T005 y T007.
- US1: T009 y T010 en paralelo; luego T011 y T012.
- US2: T014.
- US3: T016 y T017 en paralelo; luego T018.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar)
Task: "e2e de generación en apps/backend/test/schedules.e2e-spec.ts"
Task: "Tests de SchedulesPage en apps/frontend/src/pages/SchedulesPage.test.tsx"

# Implementación posterior
Task: "SchedulesPage (generar + listar combinaciones)"
Task: "Ruta /schedules + enlace en HomePage"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational).
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: T013 y escenarios 1, 2 y 4 de `quickstart.md`.
5. Demostrar generación de combinaciones sin empalmes.

### Incremental Delivery

1. Setup + Foundational → motor listo.
2. US1 → generar y listar combinaciones (MVP).
3. US2 → aplicar exclusiones y turno.
4. US3 → explicar el resultado vacío.
5. Polish → documentación y verificación final.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`) y siembran catálogo, sesiones y usuarios; no llaman a Google.
- Verificar que los tests fallen antes de implementar (T002, T004, T006, T009, T010, T014, T016, T017).
- Commit después de cada tarea o grupo lógico; usar IDs `US-05.x` en el mensaje cuando aplique.
- No hay migración: la generación solo lee el catálogo y las preferencias.
- Al cerrar, actualizar la spec y `specs/README.md` (T020).

---
description: "Task list for FO-01: filtros de opciones de horario"
---

# Tasks: Filtros de opciones de horario

**Input**: Design documents from `/specs/008-filtros-horarios/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: se incluyen porque la constitución (Principio V) pide cubrir los
requisitos funcionales, en especial el motor de empalmes. En cada historia los
tests se escriben antes de la implementación y deben fallar primero.

**Organización**: el orden de entrega lo pidió el responsable del producto:

1. **PR A**, backend de las historias 1 a 5, dividido en dos por tamaño:
   - **PR A1** (`feat/schedule-filters-range-sort`): contratos, migración del rango, rango y orden. Cubre T001–T025.
   - **PR A2**: tiempo libre, horarios apartados, materias quitadas, grupos fijados, contador y causas, y el cierre. Cubre T026–T038.
2. **PR B**, backend de la historia 6: fase 9.
3. **Puerta del mockup**: fase 10. Nada de la interfaz empieza sin la aprobación.
4. **PR de la interfaz**: fase 11.
5. **Cierre**: fase 12.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo: distintos archivos, sin dependencias pendientes.
- **[Story]**: historia de la spec, de US1 a US6.

## Path Conventions

- Backend: `apps/backend/src/`, `apps/backend/prisma/`, `apps/backend/test/`.
- Contratos: `packages/shared/src/`. Después de cambiarlos, ejecutar `npm run build:shared`.
- Frontend: `apps/frontend/src/`.
- Mientras corre el servidor de desarrollo del backend, no usar
  `npm run build --workspace=backend`. Usar
  `npx tsc -p tsconfig.build.json --noEmit` desde `apps/backend`.

---

## Phase 1: Setup (contratos compartidos del PR A)

**Purpose**: los tipos nuevos existen en `packages/shared` antes de tocar los consumidores (Principio I).

- [X] T001 En `packages/shared/src/schedules.ts`, extender `GenerateSchedulesRequest` con los campos opcionales `sort?: ScheduleSort | null`, `maxFreeMinutes?: number | null`, `blockedTimes?: BlockedTime[]`, `droppedSubjectIds?: string[]`, `pinnedOfferingIds?: string[]` y `overlapSubjectIds?: string[]`. Agregar:
  - los tipos `ScheduleSort = 'EARLIEST_EXIT' | 'LATEST_ENTRY' | 'LEAST_FREE'`, `BlockedTime { desde; hasta; dias }`, `BlockingFilterKind` y `BlockingFilter { kind; index; offeringId; totalWithout }`;
  - en `ScheduleGenerationResponse`, los campos `totalWithoutFilters: number`, `blockingFilters: BlockingFilter[]` e `ignoredPinnedOfferingIds: string[]`.

  Todo tal como está en [contracts/generate-schedules.md](./contracts/generate-schedules.md). `ScheduleCombination.overlaps` se agrega en T040, en el PR B.

  **División A1/A2**: en A1 solo se agregó `sort` a la petición, porque los demás campos de la petición todavía no hacen nada y no deben aceptarse en silencio. Los campos de respuesta (`totalWithoutFilters`, `blockingFilters`, `ignoredPinnedOfferingIds`) y los tipos de `BlockingFilter` sí están en A1, con valores vacíos hasta A2. `maxFreeMinutes`, `blockedTimes`, `droppedSubjectIds`, `pinnedOfferingIds` y `overlapSubjectIds` entran en A2 y B junto con su lógica.
- [X] T002 [P] En `packages/shared/src/preferences.ts`, agregar `HourRange { desde: string | null; hasta: string | null }` y `HourRangePayload = HourRange`, y el campo `hours: HourRange` en `PreferencesResponse`. `shift` se queda: es el adaptador temporal (R8). Ver [contracts/preferences-hours.md](./contracts/preferences-hours.md).
- [X] T003 Re-exportar los tipos nuevos en `packages/shared/src/index.ts` y ejecutar `npm run build:shared`. Después, actualizar los datos de prueba del frontend que construyen `ScheduleGenerationResponse` o `PreferencesResponse` para agregar los valores vacíos:
  - `totalWithoutFilters` igual a `total`, `blockingFilters: []` e `ignoredPinnedOfferingIds: []`;
  - `hours: { desde: null, hasta: null }`.

  Los archivos son `apps/frontend/src/pages/SchedulesPage.test.tsx`, `apps/frontend/src/data/StudentDataProvider.test.tsx` y los demás que marque `npm run build --workspace=frontend`. El frontend debe compilar sin otro cambio.

---

## Phase 2: Foundational (bloquea a todas las historias del backend)

**Purpose**: tiempo en medias horas, columnas del rango, un motor que cuenta y una línea base que demuestra SC-005.

- [X] T004 [P] Escribir los tests (fallando) en `apps/backend/src/common/time.spec.ts` para `parseHalfHour(value: string): number | null`:
  - `'07:00'` da 420, `'13:30'` da 810, `'24:00'` da 1440;
  - `'07:15'`, `'7:00'`, `'25:00'` y `''` dan `null`.
- [X] T005 Implementar `parseHalfHour` en `apps/backend/src/common/time.ts` hasta que T004 pase. Acepta solo `HH:MM` de 00:00 a 24:00, en múltiplos de 30 minutos.
- [X] T006 Cambiar `apps/backend/prisma/schema.prisma`:
  - agregar en `User` los campos `earliestStartMin Int?` y `latestEndMin Int?`, con comentarios `///` («entro después de» y «salgo antes de», en minutos desde medianoche, null = sin límite);
  - quitar `preferredShift` y el `enum Shift`.

  Crear la migración `20261219120000_hour_range`. Prisma no puede crearla en modo no interactivo porque el cambio borra una columna con datos, así que el SQL se escribió a mano. El SQL de la migración, documentando el motivo, para que en este orden:
  1. agregue las columnas;
  2. ejecute `UPDATE "User" SET "latestEndMin" = 900 WHERE "preferredShift" = 'MORNING'`;
  3. ejecute `UPDATE "User" SET "earliestStartMin" = 720 WHERE "preferredShift" = 'AFTERNOON'`;
  4. agregue los `CHECK`: cada campo `IS NULL OR BETWEEN 0 AND 1440`, y `"earliestStartMin" IS NULL OR "latestEndMin" IS NULL OR "earliestStartMin" < "latestEndMin"`;
  5. quite la columna y ejecute `DROP TYPE "Shift"`.

  Aplicarla con `npm run db:migrate --workspace=backend`. Antes de aplicarla, dejar un usuario de prueba en `MORNING` y otro en `AFTERNOON` para comprobar la conversión (escenario 2 de [quickstart.md](./quickstart.md)).
- [X] T007 Actualizar `docs/database.md`: las columnas nuevas, la conversión desde el turno, los `CHECK` y la eliminación del enum `Shift`. Ejecutar `db:format`, `db:validate` y `db:status`; el estado debe quedar limpio.
- [X] T008 Agregar en `apps/backend/src/schedules/schedules.service.spec.ts` un test de línea base (SC-005) **antes de cambiar el motor**. Con un catálogo fijo de 3 materias, `generate(userId)` sin ajustes devuelve los ids de las combinaciones en un orden exacto y su `total`, ambos escritos de forma literal en el test. Debe pasar ahora y seguir pasando hasta el final.
- [X] T009 [P] Escribir los tests (fallando) en `apps/backend/src/schedules/schedule-engine.spec.ts`:
  - `countCombinations(subjects)` devuelve lo mismo que `generateCombinations(subjects).length`, también para cero materias o una materia sin grupos;
  - `weeklyFreeMinutes(offerings)` suma, por día, los huecos entre los intervalos ya unidos, igual que `freeGapsByDay` del frontend. Dos clases encimadas no crean tiempo libre;
  - `weekBounds(offerings)` devuelve `{ firstStart, lastEnd }` de la semana.
- [X] T010 Implementar en `apps/backend/src/schedules/schedule-engine.ts`, hasta que T009 pase:
  - una búsqueda común `searchCombinations(subjects, onLeaf)` con el mismo orden de hoy (materias por clave; grupos por sección, profesor e id);
  - `generateCombinations` y `countCombinations` sobre esa búsqueda;
  - `weeklyFreeMinutes` y `weekBounds`.

  Los tests de T008 y los de `generateCombinations` deben seguir en verde.
- [X] T011 Crear `apps/backend/src/schedules/schedule-settings.ts` con el tipo interno `ScheduleSettings` y una función `parseScheduleSettings(body: unknown): ScheduleSettings`. Por ahora solo valida `limit`, igual que hoy. Usarla desde `apps/backend/src/schedules/schedules.controller.ts`. Las historias siguientes agregan un campo cada una (R9). El test va en `apps/backend/src/schedules/schedule-settings.spec.ts`.
- [X] T012 Reorganizar `apps/backend/src/schedules/schedules.service.ts`:
  - separar la **base**: materias seleccionadas con sus grupos activos válidos, menos los profesores excluidos;
  - los **filtros**, que por ahora son solo el turno;
  - la búsqueda.

  Los mensajes de `emptyReason` de la base no cambian (FR-017). T008 y los tests existentes deben pasar sin cambios.

**Checkpoint**: el motor cuenta sin crear combinaciones, existen las columnas del rango y la línea base está fijada.

---

## Phase 3: User Story 1 — Rango de horas en lugar del turno (Priority: P1)

**Goal**: el rango (entro después de, salgo antes de) se guarda en la cuenta y la generación lo respeta. El turno queda como adaptador temporal.

**Independent Test**: `PUT /api/preferences/hours { desde: '07:00', hasta: '14:00' }`, luego `POST /api/schedules/generate {}`. Toda sesión queda dentro del rango, y un rango invertido da 400 (escenarios 2 y 3 del quickstart).

### Tests (US1)

- [X] T013 [P] [US1] Tests (fallando) en `schedule-engine.spec.ts` para `applyHourRange(offerings, { startMin, endMin })`, con cualquiera de los dos límites en `null`:
  - un grupo pasa solo si **todas** sus sesiones empiezan a la hora `startMin` o después y terminan a la hora `endMin` o antes (FR-002);
  - con ambos en `null`, devuelve todo.

  Quitar los tests de `applyShift`.
- [X] T014 [P] [US1] Tests (fallando) en `apps/backend/src/preferences/preferences.service.spec.ts`:
  - `getPreferences` devuelve `hours` en formato `HH:MM` o `null`, y `shift` derivado: (null, 15:00) da `MORNING`, (12:00, null) da `AFTERNOON` y cualquier otro rango da `ANY` (R8);
  - `setHours` guarda minutos;
  - `setShift('MORNING')` guarda (null, 900), `setShift('AFTERNOON')` guarda (720, null) y `setShift('ANY')` guarda (null, null).
- [X] T015 [P] [US1] Tests (fallando) en `apps/backend/src/preferences/preferences.controller.spec.ts` para `PUT /preferences/hours`:
  - con un cuerpo válido, llama a `setHours`;
  - da 400 con un mensaje en español para `'07:15'`, `'25:00'`, `desde >= hasta` o un campo que no sea `string` ni `null` (FR-005).
- [X] T016 [P] [US1] Tests (fallando) e2e en `apps/backend/test/preferences.e2e-spec.ts`:
  - `PUT /api/preferences/hours`, después `GET /api/preferences`, devuelve el rango guardado;
  - el turno sigue funcionando como adaptador.

  En `apps/backend/test/schedules.e2e-spec.ts`, con un rango, ninguna sesión generada sale del rango.

### Implementation (US1)

- [X] T017 [US1] En `schedule-engine.ts`, reemplazar `applyShift` y `SHIFT_CUTOFF_MINUTES` por `applyHourRange` hasta que T013 pase.
- [X] T018 [US1] En `apps/backend/src/preferences/preferences.service.ts`:
  - `getPreferences` lee `earliestStartMin` y `latestEndMin` y devuelve `hours` y `shift` derivado;
  - agregar `setHours(userId, range)`, que devuelve el rango guardado en `HH:MM`;
  - `setShift` escribe el rango con la conversión de R2.

  El código queda hasta que T014 pase.
- [X] T019 [US1] En `apps/backend/src/preferences/preferences.controller.ts`, agregar `PUT /preferences/hours` con `parseHourRange` (valida con `parseHalfHour` y `desde < hasta`). Crear `apps/backend/src/preferences/dto/update-hours.dto.ts`. El código queda hasta que T015 pase.
- [X] T020 [US1] En `apps/backend/src/auth/auth.service.ts`, derivar `preferredShift` del rango con la misma regla que T014 para el usuario de la sesión. Actualizar `auth.service.spec.ts` y los fixtures de usuario que usaban `preferredShift` en `apps/backend/src/**/*.spec.ts` y `apps/backend/test/*.e2e-spec.ts`.
- [X] T021 [US1] En `schedules.service.ts`, aplicar `applyHourRange` con el rango guardado en lugar de `applyShift`. El rango ya no corta la búsqueda antes de tiempo con «cumple las exclusiones o el turno configurado»: es un filtro, y su causa la reporta US5 (R5). Debe pasar T016.

**Checkpoint**: Materias sigue funcionando con el turno, y el backend ya guarda y aplica el rango.

---

## Phase 4: User Story 2 — Ordenar las opciones (Priority: P1)

**Goal**: ordenar todas las combinaciones por salida más temprana, entrada más tarde o menos tiempo libre, antes del límite.

**Independent Test**: `{ sort: 'EARLIEST_EXIT', limit: 5 }` devuelve las 5 combinaciones con la salida semanal más temprana de todas (escenario 4).

- [X] T022 [P] [US2] Tests (fallando) en `schedule-engine.spec.ts` para `sortCombinations(list, sort)`:
  - `EARLIEST_EXIT` ordena por `lastEnd` ascendente;
  - `LATEST_ENTRY` ordena por `firstStart` descendente;
  - `LEAST_FREE` ordena por `weeklyFreeMinutes` ascendente;
  - en un empate se conserva el orden de entrada (FR-007);
  - con `null`, devuelve la misma lista.
- [X] T023 [P] [US2] Tests (fallando) en `schedule-settings.spec.ts`: `sort` acepta `null`, la ausencia del campo y los tres valores. Cualquier otro valor da 400.
- [X] T024 [P] [US2] Tests (fallando) en `schedules.service.spec.ts`: con `sort` y `limit: 2`, el resultado son las 2 primeras **después** de ordenar todas (FR-008), y `total` no cambia.
- [X] T025 [US2] Implementar `sortCombinations` en el motor, `sort` en `parseScheduleSettings`, y ordenar en el servicio antes de `slice(0, max)`. Deben pasar T022, T023, T024 y T008.

---

## Phase 5: User Story 3 — Tiempo libre máximo y horarios apartados (Priority: P2)

**Goal**: descartar las opciones con más tiempo libre del permitido y los grupos que tocan un horario apartado.

**Independent Test**: `{ maxFreeMinutes: 0 }` solo devuelve opciones sin huecos. `{ blockedTimes: [{ desde: '14:00', hasta: '15:00', dias: [] }] }` no devuelve ninguna sesión que toque ese tramo (escenarios 5 y 6).

- [X] T026 [P] [US3] Tests (fallando) en `schedule-engine.spec.ts`:
  - `applyBlockedTimes(offerings, blocked)` quita un grupo si alguna sesión, en un día del tramo, cruza `[desde, hasta)`. `dias: []` significa todos los días. Una clase que termina justo a las 14:00 no toca el tramo de 14:00 a 15:00;
  - `searchCombinations` con `maxFreeMinutes` descarta, en la hoja, las combinaciones con `weeklyFreeMinutes > maxFreeMinutes`, y 0 deja solo las que no tienen huecos (FR-009).
- [X] T027 [P] [US3] Tests (fallando) en `schedule-settings.spec.ts`:
  - `maxFreeMinutes` es un «entero de 0 a 2400 o `null`»;
  - `blockedTimes` admite «máximo 10» elementos;
  - `desde` y `hasta` deben estar en medias horas y cumplir `desde < hasta`;
  - `dias` solo admite las etiquetas en español, sin repetir.

  Cualquier otro caso da 400.
- [X] T028 [US3] Implementar `applyBlockedTimes`, el corte por tiempo libre en la búsqueda, los campos en `parseScheduleSettings` y su uso en `schedules.service.ts`. Agregar un caso e2e con un tramo apartado en `apps/backend/test/schedules.e2e-spec.ts`. Deben pasar T026 y T027.

---

## Phase 6: User Story 4 — Quitar materias, profesores y grupos fijados (Priority: P2)

**Goal**: quitar materias por ahora, fijar un grupo por materia y avisar de los fijados que ya no existen. Excluir profesores sigue usando los endpoints de siempre (FR-012), sin cambios en el backend.

**Independent Test**: escenarios 7, 8 y 9 del quickstart.

- [X] T029 [P] [US4] Tests (fallando) en `schedules.service.spec.ts`:
  - `droppedSubjectIds` quita esas materias de la búsqueda, pero no de la selección guardada;
  - un id que no está en la selección se ignora;
  - quitar todas da `total: 0` con «No queda ninguna materia activa…»;
  - `pinnedOfferingIds` deja solo ese grupo para su materia;
  - un id inactivo o desconocido aparece en `ignoredPinnedOfferingIds`, y el resultado es igual que sin fijar;
  - el fijado de una materia quitada se ignora sin aviso.
- [X] T030 [P] [US4] Tests (fallando) en `schedule-settings.spec.ts`: `droppedSubjectIds` y `pinnedOfferingIds` son arreglos de `string` sin repetidos. Otro valor da 400.
- [X] T031 [US4] Implementar los dos campos en `parseScheduleSettings` y en `schedules.service.ts`, con el filtrado a nivel de grupo antes de la búsqueda (R3). Deben pasar T029 y T030.
- [X] T032 [US4] Agregar casos e2e en `apps/backend/test/schedules.e2e-spec.ts` para un grupo fijado activo, un grupo fijado inactivo y una materia quitada.

---

## Phase 7: User Story 5 — Contador y causas de cero opciones (Priority: P2)

**Goal**: reportar `totalWithoutFilters`, y, cuando no queda ninguna opción, qué filtro las elimina y cuántas habría sin él.

**Independent Test**: con ajustes que dejan 0, `blockingFilters` nombra cada filtro cuya sola eliminación da opciones, con `totalWithout > 0` (escenario 10, SC-003).

- [X] T033 [P] [US5] Tests (fallando) en `schedules.service.spec.ts`:
  - sin rango ni ajustes, `totalWithoutFilters === total` y `blockingFilters` es `[]`;
  - con un filtro que reduce el número de opciones, `totalWithoutFilters` es el conteo de la base (la selección menos los profesores excluidos);
  - con 0 opciones y una base con resultados, se listan solo los filtros que devuelven opciones: `HOURS_FROM` y `HOURS_TO` por separado, `MAX_FREE`, `BLOCKED_TIME` con su `index` y `PINNED` con su `offeringId`;
  - una materia quitada nunca aparece como causa;
  - si la base no da opciones, se usa el `emptyReason` de hoy con `blockingFilters: []` (FR-017);
  - el caso del spec: un rango que deja a una materia sin grupos nombra el rango.
- [X] T034 [US5] Implementar en `schedules.service.ts`:
  - `totalWithoutFilters`, calculado con `countCombinations` sobre la base solo si hay algún filtro activo;
  - `blockingFilters`, contando la base con todos los filtros menos uno, solo cuando `total === 0`;
  - el mensaje de `emptyReason` para «los filtros no dejan opciones».

  Deben pasar T033 y T008.
- [X] T035 [US5] Agregar un caso e2e en `apps/backend/test/schedules.e2e-spec.ts` con dos filtros que juntos dejan 0 opciones y que se reportan con sus conteos.

---

## Phase 8: Cierre del PR A (backend, historias 1 a 5)

- [X] T036 Agregar un test de rendimiento en `apps/backend/src/schedules/schedule-engine.bench.spec.ts`, con un catálogo sintético de 8 materias de 5 grupos cada una (el peor caso real, R3). La generación con todos los filtros activos más los conteos de `blockingFilters` debe terminar en menos de 1 s (SC-001).
- [X] T037 Verificar el backend: `lint:check`, `npm test`, `test:e2e`, `tsc` o `build`, más `db:validate` y `db:status`. Verificar el frontend con `lint`, `test` y `build`: Materias sigue funcionando con el adaptador del turno. Comprobar a mano los escenarios 1 a 10 de [quickstart.md](./quickstart.md) contra la base con datos reales.
- [X] T038 Abrir el PR A desde una rama `feat/schedule-filters-engine` (se dividió en dos a pedido del responsable del producto: #76 A1 y #77 A2):
  - commits por área: `feat(shared): …`, `feat(db): …`, `feat(schedules): …` y `feat(preferences): …`;
  - cuerpo en inglés con la plantilla: Summary, Changes, Verification y Notes;
  - agregarlo al tablero en «In review».

**Checkpoint**: el backend cubre las historias 1 a 5 y el frontend actual funciona sin cambios.

---

## Phase 9: User Story 6 — Empalme en la hora extra (Priority: P3, PR B)

**Goal**: con una materia marcada por el alumno, otra clase completa puede empalmarse con una sesión suya de más de una hora, siempre que esa sesión conserve al menos 60 minutos sin empalme. Cada empalme se reporta.

**Independent Test**: la sección 4 de [quickstart.md](./quickstart.md), con Gestión de proyectos de software el viernes de 12:00 a 14:00 y otra clase de 13:00 a 14:00.

- [X] T039 [US6] Crear una rama `feat/schedule-overlap` desde `main` después del merge del PR A.
- [X] T040 [US6] En `packages/shared/src/schedules.ts`, agregar `ScheduleOverlap { subjectId; materia; otherSubjectId; dia; horaInicio; horaFin; minutos }` y `overlaps: ScheduleOverlap[]` en `ScheduleCombination`. En `packages/shared/src/saved-schedules.ts`, agregar `overlaps: ScheduleOverlap[]` en `SavedScheduleResponse`. Re-exportar, ejecutar `npm run build:shared` y agregar `overlaps: []` a los datos de prueba del frontend.
- [X] T041 [P] [US6] Tests (fallando) en `schedule-engine.spec.ts` para la búsqueda con `overlapSubjectIds` (R6):
  - **sin marcar**, nada cambia: es la regla de siempre (FR-018);
  - marcada con una sesión de 2 h, una clase de 1 h en su segunda hora se permite y queda reportada con 60 minutos;
  - una clase de 2 h encima de una sesión de 2 h no se permite, porque dejaría 0 minutos;
  - en una sesión de 3 h se pueden empalmar hasta 2 h, sumando dos clases distintas;
  - una sesión de 1 h nunca se empalma;
  - la clase completa no puede empalmarse con una segunda sesión (FR-020);
  - con dos materias marcadas, el tiempo se descuenta de una sola: la que tenga más margen y, si empatan, la de clave menor;
  - varias materias marcadas aplican la regla cada una por separado;
  - al retroceder en la búsqueda, el estado se restaura: el conteo coincide con la fuerza bruta en un caso pequeño.
- [X] T042 [P] [US6] Tests (fallando) en `schedule-engine.spec.ts`:
  - el tiempo perdido por empalme no cuenta como tiempo libre en `weeklyFreeMinutes` (FR-022);
  - un horario apartado sigue quitando el grupo aunque haya empalme permitido;
  - `findOverlaps(offerings)` sobre un conjunto guardado devuelve los mismos empalmes que la búsqueda.
- [X] T043 [US6] Implementar en `schedule-engine.ts` el chequeo de conflictos con empalme, con su estado `absorbed` y `complete` que se apila y se desapila, más `findOverlaps`, hasta que T041 y T042 pasen. Los tests de T008 y del PR A siguen en verde.
- [X] T044 [US6] En `schedule-settings.ts` y `schedules.service.ts`, recibir `overlapSubjectIds` (arreglo de `string` sin repetidos; los ids fuera de la selección se ignoran), pasarlo al motor y mapear `overlaps` con etiquetas de día y `HH:MM`. Sin marcar, todas las combinaciones llevan `overlaps: []`. Tests en `schedules.service.spec.ts` y e2e en `apps/backend/test/schedules.e2e-spec.ts`.
- [X] T045 [US6] En `apps/backend/src/saved-schedules/saved-schedules.service.ts`, calcular `overlaps` con `findOverlaps` en cada lectura (listar, guardar y renombrar) (FR-023). Agregar tests en `saved-schedules.service.spec.ts` y un caso e2e en `apps/backend/test/saved-schedules.e2e-spec.ts` que guarde una opción con empalme.
- [X] T046 [US6] Extender T036 con un caso con empalme activo en dos materias; sigue debajo de 1 s. Verificar lo mismo que en T037, más la sección 4 del quickstart. Abrir el PR B y agregarlo al tablero en «In review».

**Checkpoint**: el backend completo, de las historias 1 a 6.

---

## Phase 10: Puerta del mockup (FR-027, SC-006)

- [X] T047 Diseñar y presentar al responsable del producto un mockup navegable, con el sistema de diseño «Escritorio», en claro y oscuro, en escritorio y en celular, que incluya:
  - el panel «Ajustar opciones» como panel lateral en escritorio y hoja inferior en celular;
  - el control del rango en Materias;
  - el contador «N de M»;
  - las causas cuando no hay opciones;
  - fijar un grupo desde la leyenda;
  - la marca «con empalme» en la tira, el calendario y Guardados.

  El empalme aparece apagado y sin sugerirlo.
- [X] T048 Registrar la aprobación del mockup en `specs/008-filtros-horarios/spec.md`, en la sección Clarifications, con la fecha y el enlace. Agregar en este archivo las tareas detalladas de la fase 11 que salgan del mockup aprobado. **Ninguna tarea de la fase 11 empieza antes de esta.**

---

## Phase 11: Interfaz (tres PRs de frontend, después de T048)

Guía visual: las pantallas «FO3-*» del mockup aprobado (ver Clarifications del
2026-12-19). La interfaz va en tres PRs medianos:

- **UI-1 (horas de clase)**: T049 y T050.
- **UI-2 (panel de ajustes)**: T051 a T053.
- **UI-3 (empalme visible y revisión)**: T054 y T055.

### PR UI-1: horas de clase en lugar del turno

- [X] T049 [US1] Crear `apps/frontend/src/components/HourRangeControl.tsx` (+ `.css` y `.test.tsx`):
  - dos selectores con etiqueta, «Entro después de» y «Salgo antes de», con «Sin límite» y las medias horas de 7:00 a 22:00;
  - los atajos Mañana (salgo antes de 15:00), Tarde (entro después de 12:00) y Todo el día (sin límites), que solo llenan los selectores y se marcan pulsados cuando coinciden;
  - si la entrada no queda antes de la salida, no se guarda y se explica con un mensaje (FR-005).

  Usarlo en `apps/frontend/src/pages/PreferencesPage.tsx` en lugar del control de turno, bajo el título «Horas de clase» (FR-030). Guarda con `PUT /preferences/hours`, con la misma actualización optimista y el mismo `SaveStatus` que el resto de Materias. Actualizar `HomePage.tsx` para describir el rango en lugar del turno.
- [X] T050 [US1] Quitar el adaptador del turno en el mismo PR:
  - `PUT /preferences/shift`, `UpdateShiftDto`, `shift` en `PreferencesResponse` y `preferredShift` en el usuario de la sesión;
  - el tipo `Shift` y `ShiftPayload` de `packages/shared`;
  - sus tests y los e2e;
  - `rangeFromShift` y `shiftFromRange` de `common/hour-range.ts` si ya no tienen uso.

  Verificar lint, test y build del backend y del frontend.

### PR UI-2: panel de ajustes

- [X] T051 [US2] [US3] [US4] [US6] Crear `apps/frontend/src/components/OptionsPanel.tsx` (+ `.css` y `.test.tsx`) según el mockup:
  - el título «Ajustes», el estado «N de M opciones los cumplen» y el enlace «Ocultar»;
  - una fila por ajuste (Ordenar, Horas de clase, Horas libres, Horas apartadas, Materias, Profesores excluidos, Empalme), con su valor y una sola fila abierta a la vez (`aria-expanded`);
  - los valores cambiados con la etiqueta de marcatexto (amarillo con texto oscuro en los dos temas) y los demás en gris;
  - el contenido de cada fila:
    - Ordenar: una lista de opciones;
    - Horas de clase: `HourRangeControl`, que se guarda en la cuenta;
    - Horas libres: «Las que sean», «Ninguna, sin huecos» o «Hasta» con − y +;
    - Horas apartadas: hasta 10, cada una con desde, hasta, días y «Quitar»;
    - Materias: «Incluir» o «Quitar por ahora» y «Soltar» del grupo fijado;
    - Profesores excluidos: «Volver a incluir»;
    - Empalme: la explicación y una casilla por materia, sin marcar;
  - «Quitar mis ajustes», que borra solo los ajustes temporales.

  El estado vive solo en la página (FR-025). El componente no filtra ni ordena combinaciones (FR-024). Las etiquetas de valor salen de funciones puras en `apps/frontend/src/lib/schedule-settings-view.ts`, con sus tests.
- [X] T052 [US5] En `apps/frontend/src/pages/SchedulesPage.tsx`:
  - enviar los ajustes en cada generación, esperando un momento después del último cambio y descartando respuestas viejas;
  - en escritorio, mostrar el panel abierto a la derecha. Al ocultarlo, y siempre en celular, mostrar la fila de resumen «N de M opciones, con K ajustes»;
  - en celular, abrir el panel como hoja inferior (`role="dialog"`, foco atrapado, Escape la cierra) con «Ver las N opciones»;
  - con cero opciones por los ajustes, mostrar «Ninguna opción cumple todo» y cada causa de `blockingFilters` con «Quitar este ajuste» y cuántas opciones vuelven (FR-029). Sin `blockingFilters`, conservar el mensaje de siempre (FR-017);
  - mostrar en el panel el aviso de los grupos fijados ignorados (FR-014).
- [X] T053 [US4] En `apps/frontend/src/components/SubjectLegend.tsx`, un menú «···» por materia (FR-031) con:
  - «Fijar el grupo N» o «Soltar el grupo»;
  - «Excluir a <profesor>», que usa los endpoints de exclusión de siempre;
  - «Quitar por ahora»;
  - «Permitir empalme en la hora extra», una casilla sin marcar.

  Las materias con grupo fijado muestran «Fijo».

  Nota: para excluir desde el menú, `ScheduleSection` agrega `professorId` en el
  contrato compartido y en `schedules.service.ts` (único cambio de backend de UI-2).
  La clave pasa debajo del nombre de la materia para que la tabla quepa junto al
  panel, como en el mockup.

### PR UI-3: empalme visible y revisión final

- [X] T054 [US6] Marcar «con empalme» y mostrar el detalle de `overlaps` (FR-032 y FR-023):
  - la etiqueta en el encabezado y en `OptionStrip`;
  - el detalle bajo los datos de la opción y en la fila de la materia en `SubjectLegend`;
  - en `WeekCalendar`, las dos clases lado a lado y la hora perdida rayada;
  - en `SavedScheduleCard` y `SavedSchedulesPage`, la etiqueta y el detalle.

  Las funciones de presentación nuevas van en `apps/frontend/src/lib/schedule-view.ts` con sus tests.
- [X] T055 Revisar el teclado y el lector de pantalla del panel y de la hoja inferior (FR-033). Ejecutar axe en claro y oscuro con 0 violaciones, y verificar con Playwright contra el mockup. Ejecutar lint, test y build del frontend, y abrir el PR.

---

## Phase 12: Polish & Cross-Cutting Concerns

- [X] T056 [P] Actualizar `CLAUDE.md`, en Architecture, con la preferencia de rango en lugar del turno, el motor con filtros, orden, conteos y empalme opcional, y el panel de Horarios. Actualizar `docs/auth.md` si menciona `preferredShift`.
- [X] T057 [P] Marcar FO-01 como terminada en `specs/README.md` y ejecutar todos los escenarios de [quickstart.md](./quickstart.md) con datos reales.
- [X] T058 Dibujar en el calendario de Horarios los horarios apartados del panel, como en el mockup (decisión del 2026-12-19): una banda «Apartado, 9:00 a 10:00» por tramo de días seguidos, recortada a las horas del calendario, y sin «Hora libre» debajo. Helpers `toBlockedBands` y `withoutBlocked` en `apps/frontend/src/lib/schedule-view.ts`, prop `blockedTimes` en `WeekCalendar` con los horarios que se enviaron en la respuesta mostrada, y sus tests.

---

## Dependencies & Execution Order

- **Setup (T001–T003)**: no depende de nada. Bloquea al resto.
- **Foundational (T004–T012)**: depende de Setup. T006 y T007 van juntas. T008 va antes de T010 y T012.
- **US1 (T013–T021)**: depende de Foundational.
- **US2, US3, US4**: dependen de Foundational y no dependen entre sí. Todas tocan `schedule-settings.ts` y `schedules.service.ts`, así que conviene hacerlas en orden: US1, US2, US3, US4.
- **US5 (T033–T035)**: depende de US1, US3 y US4, porque las causas recorren el rango, el tiempo libre, los horarios apartados y los grupos fijados.
- **Cierre del PR A (T036–T038)**: depende de US1 a US5.
- **US6 (T039–T046)**: depende del merge del PR A.
- **Mockup (T047–T048)**: se puede preparar mientras se hace el backend, pero la aprobación es obligatoria antes de la fase 11.
- **Interfaz (T049–T055)**: depende de T048 y del merge del PR B. UI-2 depende de UI-1 (usa `HourRangeControl`) y UI-3 de UI-2.
- **Polish (T056–T058)**: al final.

## Parallel Example: Foundational

```text
T004 test time · T009 test engine (en paralelo)
→ T005 time · T010 engine
T006 migración → T007 docs (independiente del motor)
T008 línea base → T012 servicio
```

## Parallel Example: User Story 1

```text
T013 test engine · T014 test preferences service · T015 test controller · T016 e2e (en paralelo)
→ T017 engine · T018 service → T019 controller → T020 auth → T021 schedules service
```

## Parallel Example: User Story 6

```text
T041 test reglas · T042 test tiempo libre/guardados (en paralelo)
→ T043 motor → T044 servicio de generación · T045 guardados (en paralelo)
```

## Implementation Strategy

### MVP (P1): US1 y US2

1. Setup y Foundational.
2. US1 (rango) y US2 (orden).
3. **Parar y validar**: escenarios 1 a 4 del quickstart. Con eso ya hay valor por HTTP, aunque la interfaz no exista todavía.

### Entrega incremental

1. **PR A**: US1 a US5, cerrado con T036 a T038.
2. **PR B**: US6.
3. **Mockup aprobado**: T047 y T048.
4. **PRs de la interfaz**: UI-1 (T049 y T050), UI-2 (T051 a T053) y UI-3 (T054 y T055).
5. **Polish**: T056 y T057.

Cada historia se cierra con sus tests en verde, lint y build, y su escenario del
quickstart. La línea base de T008 debe seguir en verde en todos los PRs (SC-005).

### Commits sugeridos (Conventional Commits)

- `feat(shared): schedule filter contracts and hour range`
- `feat(db): replace the shift with an hour range`
- `feat(schedules): hour range, sort, free time and blocked times (FO-01 US1–US3)`
- `feat(schedules): drop subjects, pin groups and blocking filters (FO-01 US4–US5)`
- `feat(preferences): hour range endpoint with a temporary shift adapter`
- `feat(schedules): opt-in overlap in the extra hour (FO-01 US6)`
- `feat(frontend): options panel and hour range (FO-01)`

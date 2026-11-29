# Research: Algoritmo de generación sin empalmes

**Feature**: `005-algoritmo-sin-empalmes` | **Date**: 2026-11-29

Decisiones técnicas para implementar US-05 sobre el catálogo (US-01), la
autenticación (US-02) y las preferencias (US-04). Cada decisión incluye la
alternativa evaluada.

## R1. Sin migración ni persistencia

- **Decision**: la generación es una lectura de `SubjectSelection`,
  `ProfessorExclusion`, `User.preferredShift`, `CourseOffering` y `ClassSession`.
  No se escribe nada; guardar un horario es US-06.
- **Rationale**: el motor produce combinaciones derivadas; el único estado nuevo
  es el resultado, que por el MVP se entrega y descarta.
- **Alternatives considered**: tabla de resultados cacheados: añade esquema sin
  requisito; persistir por sesión de generación: duplica US-06.

## R2. Motor de funciones puras

- **Decision**: `schedule-engine.ts` expone funciones puras (`overlaps`,
  `applyShift`, `applyExclusions`, `generateCombinations`) sin dependencias de
  Prisma; `SchedulesService` solo mapea datos de la base a esas funciones.
- **Rationale**: la lógica de empalmes es el núcleo del proyecto y debe testearse
  de forma exhaustiva y rápida sin base de datos.
- **Alternatives considered**: lógica dentro del servicio con Prisma: mezcla E/S
  con cálculo y complica los tests unitarios.

## R3. Entrada desde las preferencias del usuario

- **Decision**: `POST /schedules/generate` lee internamente `GET /preferences`
  (servicio) y las ofertas activas de las materias seleccionadas. El cuerpo solo
  acepta `limit` opcional; no se envían `subjectId`/filtros del cliente.
- **Rationale**: FR-011 y SC-004 exigen que la selección y los filtros provengan
  del usuario autenticado; reutilizar US-04 evita IDOR y duplicación de lógica.
- **Alternatives considered**: recibir la lista de materias en el cuerpo: permite
  generar para cualquier selección (no deseado) y duplica la validación.

## R4. Regla de empalme

- **Decision**: dos sesiones se empalman si comparten `weekday` y sus intervalos
  `[startMin, endMin)` se intersectan (`a.start < b.end && b.start < a.end`).
  El límite es medio abierto: una clase que termina a las 10:00 no choca con una
  que empieza a las 10:00.
- **Rationale**: las horas ya se normalizan a minutos desde medianoche (US-01) y
  la intersección medio abierta evita falsos positivos en el cambio de hora.
- **Alternatives considered**: comparar strings `HH:MM`: frágil y sin base
  numérica; intersección cerrada `<=`: considera empalme clases consecutivas.

## R5. Preferencia de turno

- **Decision**: mañana = `startMin < 720` (12:00), tarde = `startMin >= 720`. Una
  sección que cruza el mediodía se clasifica por su hora de inicio. El valor por
  defecto es 720 y se documenta como constante `SHIFT_CUTOFF_MINUTES`.
- **Rationale**: US-04 dejó el rango "configurable con default en el plan"; un
  corte al mediodía es el default más simple y predecible.
- **Alternatives considered**: exigir que **toda** la sección quede dentro del
  turno (rechaza secciones que cruzan el mediodía): pierde secciones válidas del
  catálogo real.

## R6. Exclusiones e inactivas

- **Decision**: se descarta una sección si su `professorId` está en la lista de
  excluidos de su materia, o si su oferta es `isActive = false` (FR-008).
- **Rationale**: FR-004/FR-008; la lista de exclusiones ya viene de `GET /preferences`.
- **Alternatives considered**: filtrar en el frontend: viola el Principio II y
  repite reglas de negocio.

## R7. Determinismo

- **Decision**: materias ordenadas por `clave`; secciones por `(seccion, profesor)`;
  combinaciones por la secuencia de `offeringId` de sus secciones (lexicográfico).
  La generación repetida produce el mismo conjunto y orden (FR-009, SC-005).
- **Rationale**: sin orden estable, los tests e2e y la UI serían inestables.
- **Alternatives considered**: orden por índice de inserción en la base: depende
  del plan de ejecución y no es estable entre refrescos.

## R8. Límite y total

- **Decision**: se enumeran todas las combinaciones; `limit` (default 50) corta la
  lista de salida; `total` = combinaciones completas, `returned` = `min(limit, total)`
  y `truncated = total > limit` (FR-010).
- **Rationale**: informar el total disponible exige conocerlo; para ≤7 materias y
  ≤5 secciones el conteo completo cumple SC-003.
- **Alternatives considered**: conteo por DP sin materializar: optimización
  innecesaria para la escala del MVP; paginación por cursor: más contrato sin
  beneficio actual.

## R9. Resultado vacío y errores

- **Decision**:
  - Selección vacía → `400` con mensaje "Selecciona al menos una materia." (FR-011).
  - Materia seleccionada sin ofertas activas → `200` con `combinations: []` y
    `emptyReason` que la nombra (no se omite silenciosamente).
  - Ninguna combinación sin empalmes → `200` con `emptyReason` "Las condiciones
    son demasiado estrictas…" (FR-006/007).
  - Sin sesión → `401`; `limit` inválido → `400`.
- **Rationale**: FR-006/007/011 y el caso de "materia desaparecida" de la spec.
- **Alternatives considered**: `404` para materia sin ofertas: la selección existe
  pero no es generable; un `200` vacío con explicación es más accionable.

## R10. Frontend mínimo

- **Decision**: `SchedulesPage` (ruta protegida `/schedules`) con botón "Generar
  horarios", lista de combinaciones (secciones con día/hora/profesor/salón) y
  estado vacío accionable. Enlace "Horarios" desde la landing cuando hay sesión.
- **Rationale**: US1/US3 piden generar, visualizar y entender el vacío con la menor
  cantidad de pantallas.
- **Alternatives considered**: página por combinación en detalle: complejidad
  innecesaria; vista de calendario semanal: el catálogo no expone semestre y la
  spec pide una lista de combinaciones.

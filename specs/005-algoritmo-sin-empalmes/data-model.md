# Data Model: Algoritmo de generación sin empalmes

**Feature**: `005-algoritmo-sin-empalmes` | **Date**: 2026-11-29

La feature no cambia el esquema: la generación es una lectura de `SubjectSelection`,
`ProfessorExclusion`, `User.preferredShift`, `CourseOffering` y `ClassSession`.
Este documento fija las entidades derivadas y las reglas de cálculo.

## Entradas (persistidas, leídas por US-01/US-02/US-04)

| Entrada | Origen | Uso |
| --- | --- | --- |
| Materias seleccionadas | `SubjectSelection` del usuario | Conjunto de materias a combinar |
| Profesores excluidos | `ProfessorExclusion` del usuario | Descarta secciones por `(subjectId, professorId)` |
| Turno preferido | `User.preferredShift` | Filtra secciones por hora de inicio |
| Secciones activas | `CourseOffering` (`isActive = true`) | Candidatas por materia |
| Sesiones | `ClassSession` (`weekday`, `startMin`, `endMin`) | Validación de empalmes |

## Entidades derivadas (no persistidas)

### `ScheduleSection` (una sección elegible)

| Campo | Origen |
| --- | --- |
| `offeringId` | `CourseOffering.id` |
| `subjectId` | `Subject.id` |
| `clave` | `Subject.code` |
| `materia` | `Subject.name` |
| `seccion` | `CourseOffering.section` |
| `profesor` | `Professor.name` |
| `horarios[]` | `ClassSession` formateada (`dia`, `horaInicio`, `horaFin`, `salon`) |

### `ScheduleCombination` (una combinación válida)

- Exactamente una `ScheduleSection` por materia seleccionada (FR-001, SC-006).
- Ninguna pareja de sesiones se empalma (FR-002, SC-001).
- `id` determinista: concatenación de los `offeringId` de sus secciones, separados
  por `|`, en orden de materia.

### `ScheduleGenerationResponse`

| Campo | Significado |
| --- | --- |
| `combinations[]` | Hasta `limit` combinaciones válidas |
| `total` | Número total de combinaciones válidas |
| `returned` | `min(limit, total)` |
| `truncated` | `total > limit` |
| `emptyReason` | `null` si hay resultados; si no, explica el vacío |

## Reglas de cálculo

```text
1. Leer la selección del usuario.
   ├─ vacía → 400 (FR-011)
   └─ si no, por materia: sus ofertas activas (isActive = true)

2. Filtrar secciones candidatas:
   ├─ excluir si professorId ∈ exclusions[subjectId]   (FR-004)
   ├─ excluir si no respeta preferredShift              (FR-005)
   │     MORNING  → startMin < 720
   │     AFTERNOON → startMin >= 720
   │     ANY → sin filtro
   └─ materia sin secciones candidatas → resultado vacío con emptyReason

3. Generar combinaciones (una sección por materia):
   ├─ backtracking sobre materias ordenadas por clave
   └─ descartar si una sesión se empalma con las ya elegidas:
         mismo weekday y [startMin, endMin) intersecta

4. Ordenar y limitar:
   ├─ orden determinista por secuencia de offeringId
   ├─ total = combinaciones completas
   └─ combinations = primeras `limit` (default 50), truncated si total > limit
```

## Empalme (medio abierto)

Dos sesiones `a` y `b` se empalman si:

```text
a.weekday === b.weekday  AND  a.startMin < b.endMin  AND  b.startMin < a.endMin
```

Una clase que termina exactamente cuando otra empieza **no** se considera empalme.

## Turno

| Turno | Regla |
| --- | --- |
| `MORNING` | `startMin < 720` (antes del mediodía) |
| `AFTERNOON` | `startMin >= 720` (mediodía en adelante) |
| `ANY` | sin restricción |

## Invariantes

1. Cada combinación tiene exactamente una sección por materia seleccionada.
2. Ninguna combinación contiene dos sesiones que se empalmen.
3. Ninguna combinación contiene una sección de un profesor excluido.
4. Ninguna combinación contiene una sección fuera del turno elegido.
5. Ninguna combinación contiene ofertas `isActive = false`.
6. La misma entrada y catálogo producen el mismo conjunto y orden de combinaciones.
7. Una materia sin ofertas activas produce un resultado vacío con explicación, no
   una combinación que la omita.

## Validación

| Situación | Resultado |
| --- | --- |
| Sin sesión / token inválido | `401` |
| Selección vacía | `400` ("Selecciona al menos una materia.") |
| `limit` no numérico o `<= 0` | `400` |
| Sin combinaciones válidas | `200` con `combinations: []` y `emptyReason` |

## Relación con historias futuras

- US-06 guarda una `ScheduleCombination` como `SavedSchedule` + `SavedScheduleItem`
  (referencias a `CourseOffering`), sin recalcular el motor.

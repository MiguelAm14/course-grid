# Data Model: Refinamiento de la experiencia de usuario

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-17

Esta fase **no cambia el esquema de la base de datos**. La única escritura nueva
en el servidor es cambiar `SavedSchedule.name`, columna que ya existe. El resto
del modelo describe estados del frontend derivados de los contratos actuales de
`@course-grid/shared`.

## Entidades persistidas (sin cambios de esquema)

| Entidad | Uso en esta fase | Cambio |
| --- | --- | --- |
| `SavedSchedule` | Se lista, guarda, elimina y **renombra**. | Nueva operación de actualización de `name`. |
| `SavedScheduleItem`, `CourseOffering`, `ClassSession` | Lectura para calendarios y para el aviso de grupos inactivos (`isActive`). | Ninguno. |
| `Subject`, `Professor`, `StudyPlan` | Lectura (catálogo, créditos, profesores, `lastSuccessAt`). | Ninguno. |
| Aprobaciones, selección, exclusiones y turno del alumno | Lectura y escritura con las operaciones actuales. | Ninguno. |

### Regla de validación de renombrar (FR-034, FR-035)

- `name` es texto; se recorta; no puede quedar vacío (las mismas reglas que al
  guardar).
- Solo se actualiza si `id` pertenece al alumno autenticado; si no existe o es de
  otro alumno, la respuesta es 404, igual que al eliminar.
- No cambia `createdAt` ni los grupos. `updatedAt` se actualiza solo.

## Modelos de vista del frontend

Viven en `apps/frontend/src` y no se comparten con el backend: son presentación
(Principio I: los contratos de la API no se duplican; estos tipos no son
contratos de la API).

### ThemePreference

| Campo | Tipo | Regla |
| --- | --- | --- |
| `choice` | `'light' \| 'dark' \| 'system'` | `system` si no hay valor guardado. |
| `resolved` | `'light' \| 'dark'` | `choice` o, si es `system`, la preferencia del sistema operativo. |

Se guarda en el dispositivo con la clave `cg-theme`. Al usar el conmutador se
guarda la elección explícita.

### SubjectColorMap

| Campo | Tipo | Regla |
| --- | --- | --- |
| `[subjectId]` | `number` (0–8) | Índice en la paleta de 9 marcatextos. |

Asignación (`assignColors(subjectIds, stored)` → mapa para ese conjunto):

1. Cada materia conserva su índice guardado si ninguna otra del conjunto lo usa.
2. Las que no tienen índice, o chocan, toman el primer índice libre en orden de
   clave.
3. Con más de 9 materias, los índices se repiten en orden.
4. Los índices nuevos se guardan (clave `cg-subject-colors`).

Invariantes: dentro de un conjunto de 9 materias o menos no hay dos con el mismo
color, y agregar o quitar materias no cambia el color de las demás.

### CalendarBar

Una barra del calendario (FR-023).

| Campo | Tipo | Regla |
| --- | --- | --- |
| `subjectId` | `string` | Materia de la sección. |
| `offeringId` | `string` | Grupo concreto. |
| `materia`, `seccion`, `profesor`, `salon` | `string` | Del contrato. |
| `startDay`, `endDay` | `number` (0 = lunes … 5 = sábado) | Tramo de días **consecutivos** con el mismo `startMin`/`endMin` y salón. |
| `startMin`, `endMin` | `number` | Minutos desde medianoche, convertidos de `HH:MM`. |
| `colorIndex` | `number` | De `SubjectColorMap`. |

Un grupo con sesiones lunes a jueves 10:00–11:00 produce una barra; uno con lunes
y miércoles a la misma hora produce dos.

### CombinationFacts

Datos clave de una combinación u horario guardado (FR-025, FR-026, FR-031).

| Campo | Tipo | Regla |
| --- | --- | --- |
| `entryMin` | `number` | Inicio más temprano de la semana. |
| `exitMin` | `number` | Fin más tarde de la semana. |
| `freeMinutesWeekly` | `number` | Suma, por día con clases, de los huecos entre la primera y la última clase. |
| `freeGapsByDay` | `Record<day, Array<[start, end]>>` | Huecos por día, para marcarlos en el calendario (FR-024). |
| `days` | `number[]` | Días con clases; incluye sábado solo si hay clases en sábado. |
| `autoName` | `string` | «Sales a las HH:MM» más «, N h libres a la semana» o «, sin huecos». `freeMinutesWeekly` suma los huecos de toda la semana, así que el texto lo dice: no es por día. |

### FlowStep (Inicio)

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | `'progress' \| 'subjects' \| 'schedules' \| 'saved'` | Orden fijo. |
| `complete` | `boolean` | Ver la regla de cada paso abajo. |
| `state` | `'done' \| 'current' \| 'pending'` | `current` = primer paso no completo; los anteriores `done`; los posteriores `pending`. Si todos están completos, Inicio entra en modo resumen. |

Regla de `complete` por paso:

- **progress**: al menos una materia aprobada.
- **subjects**: al menos una materia seleccionada.
- **schedules**: el alumno ya vio combinaciones en este dispositivo
  (`schedulesViewed`) **o** tiene al menos un horario guardado.
- **saved**: al menos un horario guardado.

`schedulesViewed` es una marca del dispositivo (`localStorage`, clave
`cg-schedules-viewed`) que Horarios guarda la primera vez que muestra al menos una
combinación. Así el paso «Guarda tus favoritos» puede quedar como actual después
de revisar horarios sin guardar. En otro dispositivo, el paso 3 aparece
incompleto hasta que el alumno vea combinaciones o guarde un horario.

### PendingUndo (avisos)

| Campo | Tipo | Regla |
| --- | --- | --- |
| `kind` | `'saved' \| 'deleted'` | Acción que se puede deshacer. |
| `scheduleId` | `string` | Horario afectado. |
| `expiresAt` | `number` | Ahora + 6 s. |
| `onExpire` | `() => Promise<void>` | Para `deleted`, envía el `DELETE` al expirar o en `pagehide`. |
| `undo` | `() => Promise<void>` | Para `saved`, elimina el recién creado; para `deleted`, cancela el envío. |

### Estado de guardado de una combinación

Una combinación está **guardada** si el conjunto ordenado de sus `offeringId`
coincide con el de algún `SavedScheduleResponse` del alumno. Es la misma firma que
usa el servidor para detectar duplicados.

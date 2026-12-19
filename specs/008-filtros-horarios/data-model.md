# Data Model: Filtros de opciones de horario

## Persisted

### User (changed)

| Field | Type | Rule |
| --- | --- | --- |
| `earliestStartMin` | `Int?` | «Entro después de». Null means no lower limit. 0–1440, a multiple of 30. |
| `latestEndMin` | `Int?` | «Salgo antes de». Null means no upper limit. 0–1440, a multiple of 30. |
| ~~`preferredShift`~~ | removed | Replaced by the two fields above, together with the `Shift` enum. |

- **Database constraints**, written as manual SQL in the migration and documented
  in it:
  - each field is null or between 0 and 1440;
  - when both are set, `earliestStartMin < latestEndMin`.
- **Migration `<timestamp>_hour_range`** (R2):
  1. Add both columns, nullable.
  2. `UPDATE "User" SET "latestEndMin" = 900 WHERE "preferredShift" = 'MORNING'`.
  3. `UPDATE "User" SET "earliestStartMin" = 720 WHERE "preferredShift" = 'AFTERNOON'`.
  4. Add the constraints.
  5. Drop `preferredShift` and `DROP TYPE "Shift"`.
- **Meaning**: a group fits the range when every session starts at or after
  `earliestStartMin` and ends at or before `latestEndMin` (FR-002).
- `docs/database.md` is updated in the same change.

No other table changes. Saved schedules keep their groups only (R7).

## Per request (never stored)

### ScheduleSettings: the panel

| Field | Type | Default | Rule |
| --- | --- | --- | --- |
| `sort` | `'EARLIEST_EXIT' \| 'LATEST_ENTRY' \| 'LEAST_FREE' \| null` | `null`: today's order | FR-006, FR-007 |
| `maxFreeMinutes` | `int \| null` | `null`: no limit | 0 means «sin huecos». From 0 to 2400. FR-009 |
| `blockedTimes` | `BlockedTime[]` | `[]` | At most 10. FR-010 |
| `droppedSubjectIds` | `string[]` | `[]` | Ids from the selection; others are ignored. FR-011 |
| `pinnedOfferingIds` | `string[]` | `[]` | At most one per subject; a second pin replaces the first in the UI. FR-013, FR-014 |
| `overlapSubjectIds` | `string[]` | `[]` | Opt-in only, never filled by default. FR-018 |
| `limit` | `int` | 50 | Unchanged. |

### BlockedTime

| Field | Type | Rule |
| --- | --- | --- |
| `desde` | `HH:MM` | Half hours only. |
| `hasta` | `HH:MM` | Half hours, later than `desde`. |
| `dias` | `Dia[]` | Spanish labels, unique. An empty list means every day. |

A group is excluded when any of its sessions on one of those days intersects
`[desde, hasta)` (FR-010).

### Professor exclusions

Unchanged: they stay in `PreferencesService` and are shared with Materias
(FR-012). The panel calls the existing exclusion endpoints.

## Response additions

### ScheduleGenerationResponse

| Field | Type | Meaning |
| --- | --- | --- |
| `total` | `int` | Combinations with every setting. Unchanged name. |
| `totalWithoutFilters` | `int` | Combinations with only the selection and the professor exclusions: no range and no panel setting. Equal to `total` when none is active. FR-015 |
| `blockingFilters` | `BlockingFilter[]` | Filled only when `total === 0` and `totalWithoutFilters > 0`; see R5, FR-016 and FR-017. |
| `ignoredPinnedOfferingIds` | `string[]` | Pins that are no longer active. FR-014 |

### BlockingFilter

| Field | Type | Meaning |
| --- | --- | --- |
| `kind` | `'HOURS_FROM' \| 'HOURS_TO' \| 'MAX_FREE' \| 'BLOCKED_TIME' \| 'PINNED'` | Which filter. |
| `index` | `int \| null` | Position in `blockedTimes` for `BLOCKED_TIME`. |
| `offeringId` | `string \| null` | The pinned group for `PINNED`. |
| `totalWithout` | `int` | Options there would be without it. Always > 0. |

### ScheduleCombination.overlaps (and SavedScheduleResponse.overlaps)

An array, empty unless the overlap rule was used. Each item is a `ScheduleOverlap`:

| Field | Type | Meaning |
| --- | --- | --- |
| `subjectId` | `string` | The subject whose long session takes the overlap. |
| `materia` | `string` | Its name. |
| `otherSubjectId` | `string` | The subject taken complete. |
| `dia` | `Dia` | Day label. |
| `horaInicio`, `horaFin` | `HH:MM` | The overlapped interval. |
| `minutos` | `int` | The minutes of that interval. |

## Engine state (internal)

| Name | Meaning |
| --- | --- |
| `absorbed: Map<sessionKey, minutes>` | Minutes overlapped so far in each long session of a marked subject. A session can absorb only while `duration − absorbed ≥ 60`. |
| `complete: Set<sessionKey>` | Sessions already overlapped as the complete side. They admit no other overlap. |

Both are pushed when the search chooses a group and popped when it backtracks (R6).

## Validation summary (R9)

- **400 Bad Request**:
  - time not in `HH:MM` on a half hour;
  - `desde >= hasta`;
  - an unknown day label;
  - `maxFreeMinutes` outside 0–2400;
  - more than 10 blocked times;
  - duplicate ids;
  - an unknown `sort`.
- **Not an error**:
  - stale or unknown pinned ids, which are reported back;
  - dropped or overlap ids outside the selection, which are ignored.
- The empty selection keeps today's 400. Dropping every subject gives an empty
  result with its own reason, not a 400.

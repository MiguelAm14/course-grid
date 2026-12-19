# Contract: POST /api/schedules/generate (extended)

Auth: `cg_session` cookie or Bearer (unchanged). Types live in
`packages/shared/src/schedules.ts`.

## Request

```ts
export type ScheduleSort = 'EARLIEST_EXIT' | 'LATEST_ENTRY' | 'LEAST_FREE';

export interface BlockedTime {
  desde: string; // 'HH:MM', half hours
  hasta: string; // 'HH:MM', half hours, > desde
  dias: string[]; // Spanish labels; [] = every day
}

export interface GenerateSchedulesRequest {
  limit?: number; // unchanged, default 50
  sort?: ScheduleSort | null; // FR-006/007
  maxFreeMinutes?: number | null; // 0..2400; 0 = «sin huecos» (FR-009)
  blockedTimes?: BlockedTime[]; // max 10 (FR-010)
  droppedSubjectIds?: string[]; // FR-011
  pinnedOfferingIds?: string[]; // FR-013/014
  overlapSubjectIds?: string[]; // FR-018, opt-in, never defaulted
}
```

Every new field is optional. A body of `{}` or `{ limit }` behaves exactly as
today (SC-005). The stored hour range and professor exclusions are read from the
user's preferences, not from the body.

## Response

```ts
export interface ScheduleOverlap {
  subjectId: string; // the subject whose long session takes the overlap
  materia: string;
  otherSubjectId: string; // the subject taken complete
  dia: string;
  horaInicio: string;
  horaFin: string;
  minutos: number;
}

// ScheduleSection keeps its fields and adds `professorId: string`, so the
// legend menu can exclude the professor of the option being viewed (FR-031).

export interface ScheduleCombination {
  id: string;
  sections: ScheduleSection[];
  overlaps: ScheduleOverlap[]; // [] unless the overlap rule was used (FR-021)
}

export type BlockingFilterKind =
  | 'HOURS_FROM'
  | 'HOURS_TO'
  | 'MAX_FREE'
  | 'BLOCKED_TIME'
  | 'PINNED';

export interface BlockingFilter {
  kind: BlockingFilterKind;
  index: number | null; // BLOCKED_TIME position
  offeringId: string | null; // PINNED group
  totalWithout: number; // > 0
}

export interface ScheduleGenerationResponse {
  combinations: ScheduleCombination[];
  total: number;
  returned: number;
  truncated: boolean;
  emptyReason: string | null;
  totalWithoutFilters: number; // FR-015
  blockingFilters: BlockingFilter[]; // FR-016, [] otherwise
  ignoredPinnedOfferingIds: string[]; // FR-014
}
```

## Behaviour

| Case | Result |
| --- | --- |
| No settings, no range | Same combinations, order, `total` and `emptyReason` as before. `totalWithoutFilters === total`, `blockingFilters: []`, every `overlaps: []`. |
| `sort` set | Stable sort of all combinations, then `limit`. Ties keep the engine order. |
| Base (selection + exclusions) empty | Today's `emptyReason`; `blockingFilters: []` (FR-017). |
| Filters leave 0, base > 0 | `emptyReason` says that the filters leave no option; `blockingFilters` lists each filter whose removal alone gives options. |
| Every selected subject dropped | `total: 0`, `emptyReason` «No queda ninguna materia activa…». |
| Pinned id not active | Ignored, listed in `ignoredPinnedOfferingIds`. |
| Dropped subject was pinned | The pin for that subject is ignored silently. |

## Errors

- `400` with the existing messages: empty selection; `limit` not a positive integer.
- `400`: malformed time, `desde >= hasta`, an unknown day, `maxFreeMinutes`
  out of range, more than 10 blocked times, duplicate ids, unknown `sort`.
- `401` without a session (unchanged).

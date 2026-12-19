# Research: Filtros de opciones de horario

All open points from the Technical Context are resolved here. Each decision lists
what was chosen, why, and what else was considered.

## R1. Where the panel settings live

- **Decision**: in the body of `POST /api/schedules/generate`. Every request carries
  the full set of panel settings; the server keeps no panel state. Only the hour
  range and the professor exclusions are stored, and they have their own
  preference endpoints.
- **Rationale**: FR-025 says the panel settings last only while the student is on
  Horarios. A stateless request matches that and makes every result reproducible
  from its request.
- **Alternatives**: a server-side session per user, rejected because it adds state
  and a lifetime to manage for no requirement. Query parameters were rejected
  because blocked times are a list of objects and the endpoint is already a POST
  with a body.

## R2. Hour range storage and the shift conversion

- **Decision**: add `User.earliestStartMin Int?` and `User.latestEndMin Int?` in
  minutes since midnight, with `CHECK` constraints (0–1440, start < end when both
  are set). One migration:
  - converts `preferredShift`: `MORNING → latestEndMin = 900` (15:00),
    `AFTERNOON → earliestStartMin = 720` (12:00), `ANY → both null`;
  - drops the column and the `Shift` enum.

  The API exposes the range as `HH:MM` strings, as every other time.
- **Rationale**: the product owner set the conversion. Minutes since midnight is
  the project's time convention (constitution IV). Nullable columns give «no limit»
  without magic values.
- **Alternatives**: keeping `preferredShift` next to the range was rejected; two
  sources of truth could disagree. A JSON column was rejected because it can't be
  constrained in SQL.

## R3. Search strategy and performance

- **Decision**:
  1. **Offering-level pruning** before the search. An offering is removed when:
     - any of its sessions falls outside the range (FR-002);
     - any session touches a blocked time on one of its days (FR-010);
     - the student pinned another group of the same subject (FR-013);
     - its subject is dropped (FR-011).
  2. **Backtracking search** as today, with subjects sorted by clave and offerings
     in the current deterministic order. The leaf checks the maximum free time
     (FR-009); free time is not monotonic while the search descends.
  3. **Count without materialising**: the same walk with a counter, for the extra
     totals of R5.
- **Rationale**: on the real catalog (plan 1, December 2026) the largest subjects
  have 5 active groups and most have 3–4. Eight subjects stay well under a million
  leaves before pruning, and conflicts prune most branches. Pruning offerings first
  shrinks the tree for every filter except free time. A benchmark task on the real
  catalog guards SC-001.
- **Alternatives**:
  - Generating everything and filtering afterwards wastes work on branches the
    filters already rule out.
  - A constraint solver is an extra dependency with no requirement for it.

## R4. Sorting

- **Decision**: a stable sort of the full result before the limit (FR-008). The
  keys:
  - `EARLIEST_EXIT`: the latest end of the week, ascending.
  - `LATEST_ENTRY`: the earliest start of the week, descending.
  - `LEAST_FREE`: the weekly free minutes, ascending. Free time is computed as the
    frontend shows it: the sum of gaps between merged intervals of each day.

  With no sort, the engine order is untouched, so SC-005 holds.
- **Rationale**: a stable sort keeps the current order on ties (FR-007). It needs
  the full list, which the service already holds.
- **Alternatives**: a priority queue that keeps the top N would not report the
  order for «Ver las N»; rejected.

## R5. Totals and blocking filters

- **Decision**:
  - `total` is the count with all settings.
  - `totalWithoutFilters` is the count with only the selection (minus the subjects
    dropped for this generation) and the professor exclusions, the base that Materias defined before this phase. Dropped subjects stay out of
    it: counting them back in would make «N de M» show an M smaller than N. It leaves out
    the hour range too: the range sits in the panel and the spec's edge case names
    it as a cause. It is computed only when the range or a panel setting is
    active; otherwise it equals `total`.
  - When the base itself gives nothing (no active offering, every group excluded,
    or only conflicts), the response keeps today's `emptyReason` and blames no
    filter (FR-017). The «turno configurado» wording of that message is removed,
    since the range is now reported as a filter.
  - When `total` is 0 but the base gives results, each removable filter is
    re-counted without it: the range (start and end separately), the maximum free
    time, each blocked time and each pinned group. The response lists those that
    give more than zero, as `blockingFilters`.
  - Dropping a subject or allowing an overlap only adds options, so they are never
    blamed. Dropping every subject gives an empty result with the reason «no queda
    ninguna materia activa» (spec edge case), not a 400.
- **Rationale**: this covers FR-015 to FR-017 with at most about 8 extra counting
  runs, and only on an empty result.
- **Alternatives**: a full «why not» explanation (minimal conflict sets) is much
  more complex and was not requested.

## R6. The overlap rule in the extra hour

- **Decision**: the conflict check becomes overlap-aware for marked subjects. When a
  candidate session overlaps a chosen one, the overlap is allowed only if one side,
  the **absorber**, meets all of these:
  - (a) it belongs to a subject marked by the student;
  - (b) it lasts more than 60 minutes;
  - (c) after adding this overlap, its overlapped minutes keep at least 60 minutes
    free.

  The other side, the **complete** session, must have no other overlap at all
  (FR-020). If both sides qualify, the session with more slack absorbs; on a tie,
  the subject whose clave sorts first. The search keeps:
  - overlapped minutes per absorber session;
  - a set of complete sessions.

  It reverts both on backtrack. Blocked times are pruned at offering level, so an
  overlap can never land in one (FR-022). An absorber never absorbs two sessions
  that overlap each other, because complete sessions cannot overlap anything else.
- **Rationale**: this is a literal reading of the spec. «Up to one hour remains» is
  `duration − overlapped ≥ 60`, which gives 2 h at most in a 3 h session.
- **Alternatives**: splitting long sessions into 1-hour slots before the search
  changes the shape of every session and breaks the «same output as today»
  guarantee.

## R7. Reporting overlaps

- **Decision**: every combination carries `overlaps`, an array that is empty unless
  the overlap rule was used. Each item names the absorber subject, the day, the
  overlapped start and end and the minutes, using the same labels as `horarios`.
  Saved schedules compute the same array on read with the same helper: any overlap
  inside a saved schedule can only come from the rule, so no new column is needed.
- **Rationale**: FR-021 and FR-023. Computing on read keeps saved schedules correct
  even though they don't store which subjects were marked.
- **Alternatives**: storing the overlaps would duplicate data that can always be
  derived.

## R8. Temporary shift adapter

- **Decision**: until the UI phase:
  - `PUT /api/preferences/shift` keeps its contract and writes the range with the
    R2 conversion.
  - `GET /api/preferences` and the session user keep a `shift` field derived from
    the range. Exactly (null, 15:00) gives `MORNING`, exactly (12:00, null) gives
    `AFTERNOON`, anything else gives `ANY`.
  - The new `hours` field is added next to `shift`.

  The UI PR removes the adapter, `shift` and the `Shift` type.
- **Rationale**: the backend ships first and `main` must stay working (see
  Complexity Tracking). Until the panel exists, only these two shapes can be
  stored, so the derivation is exact.
- **Alternatives**: a breaking change now would leave Materias broken until the
  mockup is approved.

## R9. Validation

- **Decision**: validate by hand, as the existing controllers do (`isShift`,
  `limit` in `schedules.controller.ts`). A pure function `parseScheduleSettings`
  in `schedules/schedule-settings.ts` turns the body into engine settings or
  throws `BadRequestException` with a Spanish message. The hours endpoint uses a
  small `parseHourRange` from the same time helpers. The rules:
  - times are `HH:MM` on half hours, and each range or blocked time needs start <
    end;
  - days are the Spanish labels;
  - lists hold unique ids;
  - at most 10 blocked times;
  - `maxFreeMinutes` is an integer from 0 to 2400;
  - `sort` is one of three values.

  Unknown ids are not an error:
  - a pinned group that is no longer active goes to `ignoredPinnedOfferingIds`
    (FR-014);
  - a dropped subject or an overlap subject that is not in the selection is
    ignored.
- **Rationale**: the backend has no `ValidationPipe` or `class-validator`. Adding
  them for one endpoint goes against constitution III (fewest dependencies). A pure
  parser is easy to unit-test. Invalid shapes are client bugs (400). Stale ids are
  normal, because the catalog changes while a student has Horarios open.
- **Alternatives**:
  - `class-validator` with a global `ValidationPipe`: a new dependency, and it
    would change how every other endpoint behaves.
  - Rejecting stale ids with a 400 would break the panel every time the portal
    refreshes.

# Quickstart: validar los filtros de opciones

This guide covers the backend phase. The UI checks are added once the mockup is
approved.

## Prerequisites

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend   # applies <timestamp>_hour_range
npm run build:shared
```

You need a signed-in student with at least 3 selected subjects of the real catalog.

## 1. Automated checks

```bash
npm run db:validate --workspace=backend && npm run db:status --workspace=backend
npm run lint:check --workspace=backend
npm test --workspace=backend          # engine rules FR-001…FR-023
npm run test:e2e --workspace=backend  # generate, preferences/hours, saved-schedules
npm run build --workspace=backend     # only while the dev watch server is stopped
npm test --workspace=frontend && npm run build --workspace=frontend  # shift adapter keeps Materias working
```

## 2. Shift migration (FR-004)

Before migrating, set one test user to `MORNING` and one to `AFTERNOON`. After
`db:migrate`:

- `GET /api/preferences` returns `hours: { desde: null, hasta: '15:00' }` with
  `shift: 'MORNING'` for the first user.
- It returns `hours: { desde: '12:00', hasta: null }` with `shift: 'AFTERNOON'`
  for the second.

## 3. Scenarios over HTTP

Send each request as `POST /api/schedules/generate` with the session cookie. See
[contracts/generate-schedules.md](./contracts/generate-schedules.md).

| # | Body or step | Expected |
| --- | --- | --- |
| 1 | `{}`, before and after the change | Identical `combinations` (ids and order) and `total` (SC-005). |
| 2 | `PUT /preferences/hours { desde: '07:00', hasta: '14:00' }`, then `{}` | Every session is inside 07:00–14:00. `totalWithoutFilters >= total`. |
| 3 | `PUT /preferences/hours { desde: '15:00', hasta: '14:00' }` | `400` with a reason (FR-005). |
| 4 | `{ sort: 'EARLIEST_EXIT', limit: 5 }` | The 5 combinations with the earliest weekly exit among all of them (FR-008). |
| 5 | `{ maxFreeMinutes: 0 }` | Only combinations with no gaps, or `total: 0` with `MAX_FREE` in `blockingFilters`. |
| 6 | `{ blockedTimes: [{ desde: '14:00', hasta: '15:00', dias: [] }] }` | No session touches 14:00–15:00 on any day. |
| 7 | `{ pinnedOfferingIds: ['<id of a group>'] }` | Every combination contains that group. |
| 8 | `{ pinnedOfferingIds: ['<inactive id>'] }` | The id appears in `ignoredPinnedOfferingIds`; the result is as if there were no pin. |
| 9 | `{ droppedSubjectIds: [<every selected id>] }` | `total: 0`, «no queda ninguna materia activa». |
| 10 | Settings that leave 0 | `blockingFilters` names each filter whose removal alone gives options, each with `totalWithout > 0` (SC-003). |
| 11 | `{ overlapSubjectIds: [] }` vs omitted | The same result: overlap is never on by default (FR-018). |

## 4. Overlap in the extra hour (story 6)

Use the engine unit fixtures, or a real subject with a 2 h session such as
Gestión de proyectos de software (12:00–14:00 on Friday):

- Mark that subject in `overlapSubjectIds`. Combinations may now include a class
  from 13:00 to 14:00 on Friday. Each one has an `overlaps` entry: that subject,
  Viernes, 13:00–14:00, 60 minutes.
- The same class from 12:00 to 14:00 (it would leave 0 minutes) never appears.
- Without the mark, no combination has `overlaps`.
- Save one combination that has an overlap. `GET /api/saved-schedules` returns the
  same `overlaps` (FR-023).

## 5. Performance (SC-001)

The engine benchmark test runs 8 subjects of the real catalog with every filter
and with overlap on. Each generation, including the counts for
`blockingFilters`, must finish in under 1 s.

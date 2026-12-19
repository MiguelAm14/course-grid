# Implementation Plan: Filtros de opciones de horario

**Branch**: `008-filtros-horarios` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/008-filtros-horarios/spec.md`

## Summary

The student narrows and sorts the generated combinations without leaving Horarios.
The hour range replaces the Mañana/Tarde shift and is saved on the account; every
other panel setting travels with each generation request and is never stored. All
rules run in the backend schedule engine:

- range;
- maximum free time;
- blocked times;
- dropped subjects;
- pinned groups;
- sorting;
- counting;
- the causes of an empty result;
- the opt-in overlap in the extra hour of a long session.

The frontend only sends the settings and renders the result. Delivery is backend
first. The panel UI starts only after the product owner approves a mockup.

Technical approach (details in [research.md](./research.md)):

- **Engine**: offering-level filters (range, blocked times, pinned groups, dropped
  subjects) prune before the backtracking search. Free time is checked at the leaf.
  Sorting is a stable sort over the full result before the limit. Counting reuses
  the same search without materialising combinations.
- **Overlap rule**: the conflict check becomes a small state machine. It tracks the
  minutes lost per long session of a marked subject and which sessions are already
  overlapped, and reverts on backtrack.
- **Range**: two nullable columns on `User` replace `preferredShift`. A migration
  converts the old values (Mañana → exit by 15:00, Tarde → entry from 12:00). Until
  the UI phase, the existing shift endpoint stays as a thin adapter over the range,
  so the current frontend keeps working.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 22

**Primary Dependencies**: NestJS 12, Prisma 7 with `@prisma/adapter-pg`, React 19 + Vite 8 (UI phase only)

**Storage**: PostgreSQL 17. `User` gains `earliestStartMin` and `latestEndMin` (nullable ints) and loses `preferredShift` plus the `Shift` enum.

**Testing**: Vitest (backend unit and e2e, frontend unit). Engine rules get exhaustive unit tests.

**Target Platform**: Web app (NestJS API + SPA)

**Project Type**: npm workspaces monorepo: `apps/backend`, `apps/frontend`, `packages/shared`

**Performance Goals**: SC-001. Every panel change is answered in under 1 s for up to 8 subjects of the real catalog. The worst case on the real catalog is about 5 groups per subject; see R3.

**Constraints**:

- FR-024: the frontend never filters, sorts or drops combinations.
- SC-005: with no range, no panel settings and no overlap subjects, the combinations, their order and the counts are the same as today. The only change is the new fields with their empty defaults.
- Panel settings are stateless per request (FR-025).

**Scale/Scope**: one engine module, one service, one controller DTO, the preferences module, `packages/shared` contracts, one migration. UI phase: the Horarios panel and the Materias range control.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
| --- | --- | --- |
| I. Strict TS and shared contracts | New request and response fields and the range payload are defined in `packages/shared` first, then built, then consumed. No duplicated types. | Pass |
| II. Monorepo boundaries | The rules live in the backend engine. The frontend sends settings and renders. Prisma stays inside the backend. | Pass |
| III. Scope by specs | Post-MVP phase with an explicit product-owner decision (2026-12-18). Spec 008 is approved and registered as FO-01 in `specs/README.md`. Backend, shared and schema changes are declared in the spec (FR-003, FR-004, FR-024). No credit limits or prerequisites. | Pass |
| IV. Versioned data | One versioned migration converts `preferredShift` into the range columns and drops the enum. `docs/database.md` is updated in the same change. | Pass |
| V. Verify before closing | Lint, tests and build per workspace. For the database: `db:format`, `db:validate`, `prisma generate`, the migration and a clean `db:status`. Engine rules have unit tests that mirror FR-001…FR-023. | Pass |

**Post-design re-check (after Phase 1)**: still passes. The only extra moving part is the temporary shift adapter; see Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/008-filtros-horarios/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R9
├── data-model.md        # Phase 1: entities, validation, migration
├── quickstart.md        # Phase 1: how to validate end to end
├── contracts/
│   ├── generate-schedules.md   # POST /api/schedules/generate (extended)
│   ├── preferences-hours.md    # PUT /api/preferences/hours (new) + shift adapter
│   └── saved-schedules.md      # overlaps in saved schedules
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/shared/src/
├── schedules.ts          # GenerateSchedulesRequest (settings), ScheduleSort, BlockedTime,
│                         # ScheduleOverlap, ScheduleCombination.overlaps, response counts/causes
├── preferences.ts        # HourRange, PreferencesResponse.hours, HourRangePayload
└── saved-schedules.ts    # SavedScheduleResponse.overlaps

apps/backend/
├── prisma/schema.prisma                      # User.earliestStartMin / latestEndMin, drop Shift
├── prisma/migrations/<ts>_hour_range/        # data conversion + column drop
├── src/schedules/schedule-engine.ts          # filters, overlap-aware search, count, sort, free time
├── src/schedules/schedule-engine.spec.ts
├── src/schedules/schedules.service.ts        # settings → engine, causes, totals, mapping
├── src/schedules/schedule-settings.ts         # parse + validate the request body (pure, R9)
├── src/schedules/dto/generate-schedules.dto.ts
├── src/preferences/preferences.service.ts    # hours get/set, shift adapter
├── src/preferences/dto/update-hours.dto.ts
├── src/saved-schedules/saved-schedules.service.ts  # overlaps for saved schedules
└── test/schedules.e2e-spec.ts, test/preferences.e2e-spec.ts, test/saved-schedules.e2e-spec.ts

apps/frontend/src/        # UI phase, only after the mockup is approved
├── components/OptionsPanel.tsx (+ .css)      # «Ajustar opciones», bottom sheet on phones
├── components/HourRangeControl.tsx           # shared by Materias and the panel
├── pages/SchedulesPage.tsx                   # sends settings, renders counts/causes/overlaps
├── pages/PreferencesPage.tsx                 # range instead of shift
└── components/WeekCalendar.tsx, OptionStrip.tsx  # «con empalme» marks
```

**Structure Decision**: existing monorepo layout. The engine stays a set of pure
functions in `schedule-engine.ts`. The service only loads data, maps settings and
shapes the response.

**Delivery** (medium PRs, one per block):

1. **Backend A**, stories 1–5:
   - shared contracts;
   - migration and range, plus the shift adapter;
   - engine filters, sort, count and causes;
   - e2e tests.
2. **Backend B**, story 6: the overlap rule in the engine, plus overlaps in generation and saved schedules.
3. **Gate**: a mockup of the panel and of the Materias range is presented and approved by the product owner (FR-027, SC-006).
4. **Frontend**, the UI requirements FR-028…FR-033:
   - the panel, the range control and the «con empalme» marks;
   - the shift adapter and the `Shift` type are removed in the same PR.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Temporary shift adapter: `PUT /preferences/shift` and `shift` in responses are derived from the range until the UI phase | Backend ships first, and the current frontend still sends and reads `shift`. Without the adapter, `main` would have a broken Materias page between the backend PRs and the UI PR. | Changing the frontend in the backend PR would build UI before the mockup is approved (FR-027). Keeping `preferredShift` as a second source of truth would let the two disagree. |
| Extra engine runs to count «without panel filters» and to find the blocking filters | FR-015 and FR-016 need totals for alternative settings. | Asking the client to call again per filter would move rule logic to the frontend (FR-024) and multiply round trips. The extra runs only count, and the cause search only runs when the result is empty. |

# Data Model: Elegir carrera

One schema change: `User.planId`. Everything else reuses existing tables.
Decisions: [research.md](./research.md) R2, R5, R6, R7, R9.

## AcademicPlan (existing, now filled from the portal)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | UUID | unchanged |
| `code` | String, unique | The portal's option `value`, case-sensitive (`a` ≠ `A`). |
| `name` | String? | The portal's option text, trimmed («INGENIERIA MECATRONICA»). Filled or updated on every successful page read (FR-001). `null` only for a career known by code before its name was read. |
| `createdAt` | DateTime | unchanged |

**Rules**

- Never deleted. A career the portal stops listing keeps its name, subjects and
  last offering (FR-003).
- A rename only updates `name`. Accounts point to `id`, so their career does
  not change.
- «Has groups» is derived: at least one `CourseOffering.isActive` among its
  subjects. It is not stored.

## User (changed)

| Field | Type | Notes |
| --- | --- | --- |
| `planId` | UUID?, FK → `AcademicPlan.id`, `onDelete: SetNull`, indexed | **New.** The account's career (FR-011). `null` until the student picks one. |

All other fields are unchanged. The hour range (`earliestStartMin`,
`latestEndMin`) stays per account and is shared by every career (FR-018).

**Prisma sketch**

```prisma
model User {
  // …existing fields…
  /// The student's career. Null until they pick one (spec 010, FR-011).
  planId String?       @db.Uuid
  plan   AcademicPlan? @relation(fields: [planId], references: [id], onDelete: SetNull)

  @@index([planId])
}

model AcademicPlan {
  // …existing fields…
  users User[]
}
```

**State**

```text
no career (planId = null) ──pick──▶ career X ──change──▶ career Y ──undo/change──▶ career X …
```

The account never goes back to «no career» through the API: there is no
endpoint to clear it.

## Migration `…_user_plan` (column + FR-019 backfill)

1. Add the column `planId`, the foreign key and the index.
2. Backfill (R9). For each user, the careers of their data are the union of:
   - `ApprovedSubject.subjectId → Subject.planId`
   - `SubjectSelection.subjectId → Subject.planId`
   - `ProfessorExclusion.subjectId → Subject.planId`
   - `SavedSchedule → SavedScheduleItem.offeringId → CourseOffering.subjectId → Subject.planId`

   Then:
   - plan with `code = '1'` among them → that plan;
   - otherwise exactly one distinct plan → that plan;
   - otherwise → `NULL`, and the student picks at the next sign-in.
3. The migration is applied by `prisma migrate deploy` (Render build) before the
   new code serves. It is not edited after it is applied.

## Student data per career (existing tables, no change)

| Table | Career comes from | Read filter (current career = C) | Write check |
| --- | --- | --- | --- |
| `ApprovedSubject` | `subject.planId` | `listSubjects` already lists only C's subjects | The subject must belong to C, else 404. |
| `SubjectSelection` | `subject.planId` | `subject.plan.code = C` | The subject must belong to C, else 404. |
| `ProfessorExclusion` | `subject.planId` | `subject.plan.code = C` | The subject must belong to C, else 404. |
| `SavedSchedule` | its items' `offering.subject.planId` (all the same, by the write check) | `items.some.offering.subject.plan.code = C` | Every offering must belong to C, else 404. |

Changing the career touches only `User.planId`. Rows of other careers stay and
reappear when the student comes back (FR-016, SC-005). The duplicate check for
saved schedules compares offering sets, and offerings belong to one career, so
it needs no change.

## ScrapeRun (existing, no schema change)

- The new code `PORTAL_BLOCKED` is serialized into `errorMessage` like the other
  codes and parsed back by `parseErrorMessage`. Its `status` is `FAILED`
  (FR-009).
- Each career keeps its own runs and its own 70 h cache window (FR-005).

## Configuration (no secrets)

| Variable | Default | Where | Notes |
| --- | --- | --- | --- |
| `SCRAPER_PORTAL_GAP_SECONDS` | 30 | backend | Base pause between two portal requests (FR-007). |
| `SCRAPER_PORTAL_JITTER_SECONDS` | 10 | backend | Random ± variation. Must be lower than the gap. |
| `SCRAPER_PLANS` (GitHub variable) | — | workflow | **Removed.** The workflow reads the career list from the API. |

The 6 h block window is a constant in `scraper/constants.ts`, not a variable.

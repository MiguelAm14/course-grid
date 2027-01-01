# Database

Course Grid uses **PostgreSQL 17**, **Prisma ORM 7** and **Docker Compose** for
local development. Production runs on Neon (PostgreSQL 18, see
[Production](#production)). This document describes the schema, the conventions and the
commands needed to work with the database.

## Stack

| Layer | Technology |
| --- | --- |
| Database | PostgreSQL 17 (`postgres:17-alpine`) |
| ORM | Prisma ORM 7.10.x (`prisma-client` generator) |
| Driver | `@prisma/adapter-pg` (required by Prisma 7) |
| Local runtime | Docker Compose |
| Encoding | UTF-8 |

Prisma 7 generates the client into `apps/backend/src/generated/prisma`. That
directory is ignored by git and regenerated with `prisma generate`.

> **Important:** the `latest` tag of the `prisma` package currently points to
> Prisma 8 (release candidate). The project is pinned to Prisma 7. Do not run
> `npm install prisma@latest`; use the versions declared in
> `apps/backend/package.json`.

## Setup

1. Create the local environment file:

   ```bash
   cp apps/backend/.env.example apps/backend/.env
   ```

   On PowerShell:

   ```powershell
   Copy-Item apps/backend/.env.example apps/backend/.env
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start PostgreSQL:

   ```bash
   npm run db:up
   ```

4. Apply the migrations:

   ```bash
   npm run db:migrate --workspace=backend
   ```

5. Start the application:

   ```bash
   npm run dev
   ```

The same `apps/backend/.env` file is used by NestJS, Prisma and Docker Compose
(via `env_file`), so credentials are defined only once.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER` | PostgreSQL user created by the container |
| `POSTGRES_PASSWORD` | PostgreSQL password |
| `POSTGRES_DB` | Database name |
| `DATABASE_URL` | Connection string used by Prisma and NestJS |

`DATABASE_URL` must use the same user, password and database name as the
`POSTGRES_*` variables.

## Data model

The database covers the six MVP user stories:

| Story | Tables |
| --- | --- |
| US-01 Scraper/cache | `AcademicPlan`, `Subject`, `Professor`, `CourseOffering`, `ClassSession`, `ScrapeRun` |
| US-02 Google auth | `User` |
| CA-01 Choose a career | `User.planId`, `AcademicPlan.name` |
| US-03 Approved subjects | `ApprovedSubject` |
| US-04 Course cart and filters | `SubjectSelection`, `ProfessorExclusion`, `User.earliestStartMin`, `User.latestEndMin` |
| US-05 Schedule engine | Reads active `CourseOffering` rows and their `ClassSession` rows |
| US-06 Saved schedules | `SavedSchedule`, `SavedScheduleItem` |

```mermaid
erDiagram
    AcademicPlan ||--o{ Subject : contains
    AcademicPlan ||--o{ ScrapeRun : logs

    Subject ||--o{ CourseOffering : offers
    Professor ||--o{ CourseOffering : teaches
    CourseOffering ||--o{ ClassSession : schedules

    User ||--o{ ApprovedSubject : approves
    Subject ||--o{ ApprovedSubject : is_approved

    User ||--o{ SubjectSelection : selects
    Subject ||--o{ SubjectSelection : is_selected

    User ||--o{ ProfessorExclusion : excludes
    Subject ||--o{ ProfessorExclusion : belongs_to
    Professor ||--o{ ProfessorExclusion : is_excluded

    User ||--o{ SavedSchedule : saves
    SavedSchedule ||--o{ SavedScheduleItem : contains
    CourseOffering ||--o{ SavedScheduleItem : is_included
```

### Catalog

- **`AcademicPlan`** — academic plan taken from the scraper's `ddlPlan` value.
  The `code` is unique. `name` is optional because the source does not expose it.
- **`Subject`** — a course (materia). Unique by `(planId, code)`. `credits` is
  nullable because the source grid does not expose credits yet.
- **`Professor`** — unique by `name`.
- **`CourseOffering`** — a section (materia + profesor + sección). Unique by
  `(subjectId, professorId, section)`. This is the stable identity used by the
  future upsert logic (US-01.3).
- **`ClassSession`** — a scheduled block. Times are stored as `startMin` and
  `endMin`, integers representing minutes from midnight (09:00 = 540). A
  database `CHECK` constraint enforces `0 <= startMin < endMin <= 1440`.
- **`ScrapeRun`** — audit log for each scrape. The latest `SUCCESS` run is the
  cache timestamp. Failed runs keep their `errorMessage`.

### Soft delete

`CourseOffering.isActive` and `CourseOffering.lastSeenAt` implement the soft
delete:

1. A scrape upserts every offering it finds and sets `isActive = true` and
   `lastSeenAt = now()`.
2. Offerings that belonged to the plan but were not returned are marked
   `isActive = false` instead of being deleted.
3. Catalog queries filter by `isActive = true`; saved schedules can still load
   inactive offerings and warn the user if they are no longer available.

This is why `SavedScheduleItem.offeringId` uses `onDelete: Restrict`: an
offering can only be removed manually after the saved schedules that reference
it are handled.

### Student data

- **`User`** — Google identity (`googleId`, `email` unique), display name,
  photo and the global hour range (`earliestStartMin` «entro después de» and
  `latestEndMin` «salgo antes de», minutes since midnight, both nullable). `tokenVersion`
  (default `0`) is incremented on logout to revoke previously issued JWTs.
  `googleId`, `email` and `name` are nullable only because of guests (spec
  011): `isGuest` (default `false`) marks an anonymous account, `lastSeenAt`
  (default `now()`, indexed with `isGuest`) is its last use, and the manual
  `CHECK` constraint `User_identity_check` requires the three Google fields
  whenever `isGuest` is false. A guest is deleted after `GUEST_SESSION_DAYS`
  without use and every `userId` foreign key cascades, so nothing is left
  behind. The migration `guest_users` adds all of this.
  `planId` (nullable foreign key to `AcademicPlan`, `onDelete: SetNull`,
  indexed) is the student's career: null until they pick one. The student's
  data is **not** copied per career: approvals, selections, exclusions and saved
  schedules already point to subjects or offerings of exactly one career, so the
  API filters them through that relation (`subject.plan.code`) and changing the
  career only updates `planId`. The hour range belongs to the account.
  The migration `user_plan` also backfills existing accounts (spec 010,
  FR-019): plan `1` when the account has data of plan `1`, otherwise the single
  career its data belongs to, otherwise `NULL`.
- **`ApprovedSubject`** — composite primary key `(userId, subjectId)`; visual
  progress tracking, no prerequisite validation. Marking is an idempotent upsert
  by the composite key, unmarking is an idempotent `deleteMany`, and every query
  is scoped to the authenticated user (the API never accepts a `userId`).
- **`SubjectSelection`** — the "next semester" cart; unique by
  `(userId, subjectId)`. Adding is an idempotent upsert, removing is an idempotent
  `deleteMany`, and every query is scoped to the authenticated user.
- **`ProfessorExclusion`** — blacklist of professors for a subject; composite
  primary key `(userId, subjectId, professorId)`. Adding/removing is idempotent
  and scoped to the authenticated user; an empty list means every professor is
  allowed.
- **`SavedSchedule`** and **`SavedScheduleItem`** - a saved combination of
  offerings. `SavedScheduleItem` has composite primary key
  `(savedScheduleId, offeringId)`, cascades when the saved schedule is deleted and
  references offerings directly with `onDelete: Restrict`, so the schedule reflects
  the current catalog while keeping soft-deleted offerings available.

### Visual progress (US-03)

`ApprovedSubject` rows are created only by the student's explicit mark; the row is
informational and does not validate prerequisites, credits or chains.

| Operation | Write | Idempotency |
| --- | --- | --- |
| Mark approved | `upsert` by `(userId, subjectId)` | Repeating it keeps a single row |
| Unmark | `deleteMany` by `(userId, subjectId)` | Repeating it leaves zero rows |

The `userId` always comes from the verified JWT (`JwtAuthGuard` +
`@CurrentUser()`); no request body or URL carries a user id. The composite primary
key prevents duplicates at the database level, and rows for subjects that
disappear from the catalog are preserved.

`GET /api/progress/subjects` lists only the plan's subjects with at least one
active `CourseOffering`, the same offering the portal shows now. A subject whose
groups were all deactivated drops out of the list, but its `ApprovedSubject` rows
stay, so it reappears with the student's mark if the portal offers it again.

### Schedule preferences (US-04)

`SubjectSelection`, `ProfessorExclusion` and the `User` hour range are created only
by the student's explicit configuration; they are informational inputs for the
schedule engine and do not validate credits or prerequisites.

| Operation | Write | Idempotency |
| --- | --- | --- |
| Add to cart | `upsert` by `(userId, subjectId)` | Repeating it keeps a single row |
| Remove from cart | `deleteMany` by `(userId, subjectId)` | Repeating it leaves zero rows |
| Exclude professor | `upsert` by `(userId, subjectId, professorId)` | Repeating it keeps a single row |
| Re-enable professor | `deleteMany` by the composite key | Repeating it leaves zero rows |
| Update hour range | `update User.earliestStartMin, latestEndMin` | Setting the same values is a no-op |

The `userId` always comes from the verified JWT; no request body or URL carries a
user id. The composite keys prevent duplicates, and preferences are preserved when
a subject loses its active offerings.

### Schedule generation (US-05)

The engine is a read-only consumer of the active catalog and the preferences above;
it does not add tables or columns.

- **Inputs**: `SubjectSelection`, `ProfessorExclusion`, the `User` hour range,
  active `CourseOffering` rows and their `ClassSession` rows.
- **Overlap rule**: two sessions conflict when they share `weekday` and their
  half-open ranges `[startMin, endMin)` intersect.
- **Hour range rule**: a section is kept when every session starts at or after
  `earliestStartMin` and ends at or before `latestEndMin`; a null limit applies no
  filter. `CHECK` constraints keep both values within 0–1440 and `earliestStartMin <
  latestEndMin` when both are set. The migration `hour_range` converted the old
  shift: `MORNING` became `latestEndMin = 900`, `AFTERNOON` became
  `earliestStartMin = 720`, `ANY` became no limits, and dropped the `Shift` enum.
- **Determinism**: subjects are ordered by `Subject.code`, sections by
  `(section, professor)` and combinations by their offering sequence.
- **Limits**: `POST /api/schedules/generate` returns up to `limit` combinations
  (default 50) plus the full `total` and a `truncated` flag.

No migration was required for US-05; the normalized `startMin`/`endMin` columns
from US-01 already support the overlap check.

### Saved schedules (US-06)

`SavedSchedule` and `SavedScheduleItem` persist a generated combination as offering
references (no text snapshot).

- `SavedScheduleItem` uses `onDelete: Cascade` from its schedule and
  `onDelete: Restrict` to `CourseOffering`, so an inactive offering stays referenced
  and the UI can warn about it.
- Duplicate combinations are detected by comparing the set of `offeringId` per user;
  no `signature` column or migration was added.
- The `userId` always comes from the JWT; deleting another user's schedule returns
  `404` and leaves it intact.
- `SavedSchedule.name` can be edited by its owner with `PATCH /api/saved-schedules/:id`
  (trimmed, never empty). Only the name changes, never `createdAt` or the items. A
  foreign or unknown id returns the same `404` as deleting. No schema change and no
  migration (UX-01, US6).

### Session revocation

The session is a stateless JWT carrying `sub` (the user id) and `ver`
(`User.tokenVersion`). On `POST /auth/logout` the backend increments
`tokenVersion`, so every previously issued token for that user is rejected even
before its `exp` date. The `add_user_token_version` migration added the column
(`INTEGER NOT NULL DEFAULT 0`); no session table is used in the MVP.

## Naming and encoding

- Models, fields, enum names, tables and code are written in **English**.
- Stored values (subject names, professor names, classrooms, plan names) may be
  written in **Spanish**, including accents and `ñ`.
- Table names use **PascalCase** (`AcademicPlan`, `CourseOffering`, ...). Since
  `User` is a SQL reserved word, raw SQL must quote it as `"User"`.
- PostgreSQL is initialized with `--encoding=UTF8`. Prisma and the `pg` driver
  send and receive UTF-8 text, so no additional conversion is required.
- The shared API keeps Spanish weekday labels (`Lunes`, `Miércoles`, ...).
  The persistence layer maps them to the English enum values:

  | API (`DiaSemana`) | Database (`Weekday`) |
  | --- | --- |
  | `Lunes` | `MONDAY` |
  | `Martes` | `TUESDAY` |
  | `Miércoles` | `WEDNESDAY` |
  | `Jueves` | `THURSDAY` |
  | `Viernes` | `FRIDAY` |

To verify the database encoding:

```bash
docker compose exec postgres psql -U course_grid -d course_grid -c "SHOW server_encoding;"
```

The result must be `UTF8`.

## Migration workflow

After editing `prisma/schema.prisma`:

```bash
npm run db:format --workspace=backend
npm run db:validate --workspace=backend
npm run db:migrate --workspace=backend -- --name describe_the_change
```

Commit the modified schema and the new files under `prisma/migrations/`. Do not
edit generated migration files unless a manual SQL change is required (for
example a `CHECK` constraint that Prisma cannot express).

In CI/staging/production, apply pending migrations with:

```bash
npm run db:deploy --workspace=backend
```

Useful commands:

```bash
npm run db:up                    # start PostgreSQL
npm run db:down                  # stop PostgreSQL (keeps the volume)
npm run db:logs                  # follow PostgreSQL logs
npm run db:reset                 # DESTROYS the volume and starts a fresh database
                                 # (run db:migrate again afterwards)
npm run db:status --workspace=backend
npm run db:studio --workspace=backend
```

## Production

Production uses **Neon** (project `course-grid`, branch `production`, AWS
us-east-2, PostgreSQL 18). The setup is in [deployment.md](./deployment.md).

- `DATABASE_URL` is Neon's **direct** connection string (no `-pooler` in the
  host) with `sslmode=require` and without `channel_binding`. The app and
  `prisma migrate deploy` share it, through the same `@prisma/adapter-pg`
  driver.
- Migrations run at the end of every API build on Render
  (`npm run db:deploy --workspace=backend`). A failed migration fails the
  build and the previous version keeps serving.
- The migrations are plain SQL and run unchanged on PostgreSQL 17 (local) and
  18 (Neon).
- Production started with a one-time, data-only copy of the six catalog tables
  (`AcademicPlan`, `Subject`, `Professor`, `CourseOffering`, `ClassSession`,
  `ScrapeRun`) from the last local scrape, keeping their ids. No `User` or
  student data was copied.
- To run Prisma against Neon from your machine, load the string first, since
  `dotenv` does not override variables that are already set:

  ```bash
  cd apps/backend
  set -a && . ./.env.production.local && set +a
  npx prisma migrate status
  ```

## Seed data

No seed is required. Catalog rows are created by the scraper persistence layer
and users are created by the Google OAuth callback (US-02.7).

## Scraper persistence

`CatalogPersistenceService` writes a normalized snapshot in a single Prisma
interactive transaction (`timeout: 30_000`, `maxWait: 5_000`):

1. Upserts `AcademicPlan` by `code`.
2. Upserts `Subject` by `(planId, code)` and `Professor` by `name`.
3. Upserts `CourseOffering` by `(subjectId, professorId, section)` and sets
   `isActive = true` with `lastSeenAt = now`.
4. Replaces the offering's `ClassSession` rows (`deleteMany` + `createMany`).
5. Deactivates the offerings of the plan that were not present in the snapshot.
6. Records the counts in `ScrapeRun`: `offeringsFound`, `offeringsNew`,
   `offeringsUpdated`, `offeringsDeactivated`.

Safety rules:

- A scrape with zero valid offerings fails with `EMPTY_RESULT` and **does not**
  deactivate anything.
- A failed run leaves `isActive` untouched, so the previous catalog remains
  usable.
- Offerings are never hard-deleted (`SavedScheduleItem` uses `onDelete: Restrict`).
- The same scrape can run repeatedly without creating duplicates.

`ScrapeRun.errorMessage` stores the stable error code as a prefix
(`EMPTY_RESULT: …`) and readers split it with `parseErrorMessage`. The schema has
no separate `errorCode` column, so this feature required **no migration**.

## Cache policy

The latest `SUCCESS` run for a plan defines `lastSuccessAt`. A plan is stale when
it has no successful run or when
`now - lastSuccessAt >= SCRAPER_CACHE_TTL_HOURS` (24 by default).

- The manual endpoint returns the cached run (`cached: true`) while the snapshot
  is fresh, unless `force: true` is sent.
- `ScrapeSchedulerService` runs every hour and refreshes only stale plans. In
  production it is off (`SCRAPER_REFRESH_ENABLED=false`, 70 h TTL) and a daily
  GitHub Actions workflow triggers the refresh (see
  [web-scraper.md](./web-scraper.md#production)).
- A `RUNNING` run older than `SCRAPER_STALE_RUN_MINUTES` is marked `FAILED`
  before starting a new one.

## Traceability with the user stories

| Subtask | Status |
| --- | --- |
| US-01.1 — scraper script | **Done** |
| US-01.2 — relational catalog schema | **Done**: schema and initial migration |
| US-01.3 — avoid duplicate offerings | **Done**: transactional upsert + soft delete |
| US-01.4 — cache service | **Done**: 24 h TTL + hourly scheduler |
| US-01.5 — retries and error handling | **Done**: exponential backoff + classified errors |
| US-01.6 — detailed scrape logs | **Done**: `ScrapeRun` + structured logs |
| US-02.7 — create/update user after OAuth | **Done**: `User` table + `tokenVersion`; OAuth callback provisions users |
| US-03.2 — update approved subjects | **Done**: `ApprovedSubject` table + `/progress` endpoints |
| US-04.2 — filter payload types | **Done**: shared preference contracts + `/preferences` endpoints |
| US-05 - schedule engine | **Done**: pure overlap/combination engine + `/schedules/generate` (no schema change) |
| US-06.1 - saved schedule CRUD | **Done**: `SavedSchedule`/`SavedScheduleItem` + `/saved-schedules` endpoints |

All US-01 subtasks are checked in
[`specs/001-scraper-horarios-cache/spec.md`](../specs/001-scraper-horarios-cache/spec.md).

## Pending work

All six MVP stories are complete. No pending database work remains.

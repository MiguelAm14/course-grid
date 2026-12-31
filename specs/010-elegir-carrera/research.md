# Research: Elegir carrera

Decisions behind [plan.md](./plan.md). Data measured on 2026-12-31.

## R1 — Where the career list comes from

- **Decision**: parse the `<select id="plan">` of the timetable page the scraper
  already downloads (`?plan=<code>`). Read every `<option>` with a non-empty
  `value`: the code is `value` exactly as written (case-sensitive), and the name
  is the trimmed text. The parser returns the list next to the offerings, so a
  refresh learns the career list without another request (FR-001).
- **Rationale**: one GET already returns both, and the portal lists the 11
  careers on every page. Checked live on 2026-12-31 for plans 1, a and Z.
- **Alternatives considered**:
  - A separate request for the list: one more request to a site that asks bots
    not to read it.
  - A fixed list in code: it breaks when the portal adds or renames a career
    (edge cases).
- **Failure handling**: if the select is missing or empty, the offerings are
  still saved and the list stays as it was. A missing list is not a parse
  failure, because the grid is what matters.

## R2 — Saving career names

- **Decision**: `CatalogPersistenceService.upsertPlanNames(plans)` runs after
  each successful page read, in its own small transaction. It creates the
  careers that are new and updates the name when it changed. Careers that the
  portal stops listing are left untouched (FR-003). It never deletes.
- **Rationale**: `AcademicPlan.name` already exists and is nullable. A rename
  only changes the displayed name, because accounts point to the plan's id
  (edge case «renombra una carrera»).
- **Alternatives considered**: write the list inside the offerings transaction.
  That ties two unrelated writes together, and a large offerings rollback would
  also lose the list.

## R3 — Pacing every portal request (FR-006, FR-007, SC-003)

- **Decision**: a singleton `PortalPacer` used by `PortalClient.getHtml`.
  - It chains requests on a promise, so only one portal request runs at a time
    in the process.
  - Before each request it waits until `lastRequestAt + gap`, where `gap` is
    `30 s + uniform(−10 s, +10 s)`, drawn again each time.
  - It measures from the end of the previous request, so a slow answer never
    shortens the gap.
  - Clock, sleep and random are injected for tests. The gap comes from config
    (`SCRAPER_PORTAL_GAP_SECONDS`, default 30, and `SCRAPER_PORTAL_JITTER_SECONDS`,
    default 10) so local runs and e2e tests can shorten it. Production keeps the
    defaults. The minimum gap is 20 s whenever the default is used.
- **Rationale**: the pause must hold for every trigger: the workflow, the local
  cron, a forced manual refresh, and two of them at once. Only a gate on the
  single path that touches the portal guarantees that. The backend runs one
  instance (the existing in-process lock makes the same assumption).
- **Alternatives considered**:
  - Sleeping in the scheduler and the workflow: it misses overlapping callers.
  - A DB-level lock with a timestamp: only needed with several instances, which
    the free plan does not have.
- **Cache hits** never reach `PortalClient`, so they never wait and never count
  for the pause (US2 scenario 2).

## R4 — How the workflow refreshes every career

- **Decision**: the workflow keeps calling `POST /api/scraper/refresh` with
  one career per request.
  1. It reads `GET /api/catalog/plans`, refreshes the first career not yet
     attempted in this run, then reads the list again.
  2. It stops when every listed career was attempted or on the first
     `PORTAL_BLOCKED` (HTTP 503).
  3. It writes one line per career to the step summary (FR-010).

  The server's pacer does the waiting, so each request lasts at most about
  40 s plus the fetch. `timeout-minutes` goes from 15 to 25 and per-request
  `--max-time` stays at 300 s. The `plans` input and the `SCRAPER_PLANS`
  variable are removed.
- **Rationale**:
  - Every request stays short, which matters because the workflow calls
    through the static site's `/api` rewrite, whose timeout is not documented.
  - Re-reading the list covers the first production run, which knows only
    plans 1 and a. The first page read teaches the other 9, and they are
    refreshed in the same run.
- **Alternatives considered**:
  - A single `POST /api/scraper/refresh-all` that runs the whole loop. Render
    web services allow HTTP responses of up to 100 minutes, but the run goes
    through the static site's rewrite, and a 6–8 minute request is fragile.
    It would also be a new endpoint.
  - A background job started by the workflow and polled: more code (job state,
    status endpoint) for the same result.

## R5 — Detecting a block (FR-008, FR-009)

- **Decision**: `PortalClient` raises `ScrapeError('PORTAL_BLOCKED')` when:
  - the answer is HTTP 403 or 429; or
  - the body, whatever its status, is a Cloudflare challenge page. The markers
    are `cf-chl`, `challenge-platform` and `cf_chl_opt`, plus a
    `<title>Just a moment...</title>` without the timetable grid.

  `withRetry` for portal requests does not retry these. It still retries
  timeouts, network errors and 5xx answers that are not challenges.
- **Block window**: once the pacer sees `PORTAL_BLOCKED`, it refuses every
  portal request for the next 6 hours and throws `PORTAL_BLOCKED` without
  contacting the portal. The window lives in memory only and is lost when the
  service restarts.
- **HTTP mapping**: `PORTAL_BLOCKED` maps to **503 Service Unavailable**.
  `PORTAL_UNAVAILABLE` stays 502, so the workflow can tell them apart by status
  alone.
- **Storage**: the code is serialized into `ScrapeRun.errorMessage` like the
  other codes, so no migration is needed. `parseErrorMessage` learns the new
  code.
- **Rationale**: a challenge page can come back as 403 or 503. Retrying it is
  exactly the traffic that gets an IP banned. The window makes SC-004 hold even
  if a caller ignores the error.
- **Alternatives considered**: a persistent window in the DB. With one instance
  and refreshes every 3 days, memory is enough.

## R6 — The account's career

- **Decision**:
  - Add `User.planId String? @db.Uuid`, a foreign key to `AcademicPlan` with
    `onDelete: SetNull` (careers are never deleted anyway) and an index.
  - `AuthService.resolveSession` loads the user with `plan: { select: { code } }`,
    and `AuthUser.plan` is the code or `null`.
  - `PUT /api/account/plan { plan }` checks that the code exists in
    `AcademicPlan` and saves it. It returns `{ plan }`.
- **Rationale**: the guard already reads the user on every request, so the
  career comes at no extra query. A code, not an id, travels in the API,
  matching `?plan=` everywhere else.
- **Alternatives considered**:
  - Putting the career in the JWT: it would go stale on change until the next
    login.
  - Storing it in `localStorage`: it is lost across devices.

## R7 — Scoping student data to the career (FR-014, FR-016, FR-017)

- **Decision**: the server decides the career. Each student endpoint calls
  `requirePlan(user)`, which returns the code or throws **409** «Elige tu carrera
  primero.».
  - **Progress**:
    - `GET /progress/subjects` uses the account's career and ignores `?plan`,
      which stays accepted for an old cached frontend.
    - `PUT .../approval` rejects a subject of another career with 404.
  - **Preferences**:
    - `GET /preferences` returns only the selections and exclusions whose
      subject belongs to the career. The hour range stays per account (FR-018).
    - Adding a selection or exclusion for another career's subject returns 404.
  - **Schedules**: `POST /schedules/generate` uses the scoped preferences, so
    it only sees the current career.
  - **Saved schedules**:
    - `GET /saved-schedules` lists only schedules whose offerings belong to the
      career (`items.some.offering.subject.plan.code`).
    - `POST` rejects offerings of another career with 404.
    - Rename and delete keep working by id and owner.
- **Rationale**: every one of these rows already points to a subject or offering
  of exactly one career, so filtering through that relation separates the data
  without a schema change, and nothing is deleted (FR-016). A saved schedule
  never mixes careers, because creation checks every offering.
- **Alternatives considered**:
  - A `planId` column on each student table: it adds four migrations for data
    the relation already has.
  - Filtering on the client: business rules belong to the backend
    (Principle II).

## R8 — Deploying without a broken window

- **Decision**: PR B (the backend that requires a career) merges only together
  with PR C (the frontend that can pick one), one right after the other. PR A is
  independent and goes first.
- **Rationale**:
  - After PR B, a new user without a career would get 409 from the old
    frontend.
  - Existing users are backfilled (R9), so they keep working either way.
  - Render deploys both services from `main` within minutes.
- **Alternatives considered**: a temporary fallback to plan 1 for accounts
  without a career. It is code that would have to be removed later and could
  hide a missing pick.

## R9 — Backfill for existing users (FR-019, SC-006)

- **Decision**: the same migration that adds the column runs a single
  `UPDATE` in SQL.
  1. For each user, collect the careers of the subjects in `ApprovedSubject`,
     `SubjectSelection` and `ProfessorExclusion`, and of the offerings in their
     saved schedules.
  2. If plan `1` is among them, assign it.
  3. Otherwise, if exactly one career appears, assign that one.
  4. Otherwise leave `NULL`.

  The hour range does not count as data of a career.
- **Rationale**: it runs once, inside `migrate deploy`, before the new code
  serves. It is plain SQL, so an e2e test can seed users and run it.
- **Alternatives considered**: a startup script in TypeScript. It would need to
  be idempotent and removed later, and it would run after the new code is
  already serving.

## R10 — Career names on screen

- **Decision**: `apps/frontend/src/lib/plan-names.ts`:
  - **Full name**: split the portal's name into words. Map each through a
    dictionary of accented forms (INGENIERIA → Ingeniería, ELECTRICA →
    Eléctrica, ELECTRONICA → Electrónica, ENERGIAS → Energías, GESTION →
    Gestión, MECANICA → Mecánica, MECATRONICA → Mecatrónica, QUIMICA →
    Química, ADMINISTRACION → Administración). Lowercase the connectors (en,
    de, y). Unknown words get only an initial capital.
  - **Short name**: drop the leading «Ingeniería en», «Ingeniería» or
    «Licenciatura en», then keep the first word. «Energías Renovables» and
    «Gestión Empresarial» keep two words, through a small exception list.
  - A career without a name (not read from the portal yet) shows «Carrera
    <code>».
- **Rationale**: this is only presentation, so it can live in `lib/`
  (Principle II). The approved mockups use these exact short names (memory
  `career-selection-ui-mockups`).
- **Order**: the backend orders `GET /catalog/plans` by name, with unnamed
  careers last and ties broken by code, so the frontend does not reorder.

## R11 — Onboarding and change UI

- **Decision**:
  - `SessionRoot` renders `ChoosePlanPage` when the session is authenticated and
    `user.plan` is `null`.
  - The page uses the `AppLayout` skeleton with the account menu working and
    the four tabs switched off (`FolderTabs disabled`).
  - `PlanOptions` (radio group in two columns, one on phones) is shared by the
    onboarding and by `ChangePlanDialog`. The dialog is a modal from 640 px up
    and a `BottomSheet` below.
  - After `PUT /account/plan`, `AuthProvider.setUserPlan` updates the session.
    `StudentDataProvider` reloads when `user.plan` changes, and the toast
    «Ahora ves <carrera>.» offers «Deshacer», which puts the previous career
    back.
  - Pages show `LoadingLine` while reloading (memory `loading-states`).
- **Two open tabs** (edge case): the other tab keeps the old career until it
  reloads. Its next request still uses the account's career on the server, so
  the data cannot mix.
- **Rationale**: it matches the approved PNGs and reuses `BottomSheet`,
  `ToastProvider` and `LoadingLine`.

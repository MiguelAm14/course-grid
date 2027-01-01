# Research: Modo invitado

Decisions for [plan.md](./plan.md). Each one has the decision, why, and what was
rejected.

## R1 · The guest is a `User` row without a Google identity

**Decision**: guests are ordinary `User` rows with `isGuest = true`. `googleId`,
`email` and `name` become nullable. A `CHECK` constraint keeps them required
for non-guests. All student tables (`ApprovedSubject`, `SubjectSelection`,
`ProfessorExclusion`, `SavedSchedule`) and every student endpoint stay as they
are.

**Why**: the product owner chose a server-side account (option A). With a real
`User` row, all of progress, preferences, schedules, saved schedules and the
career of spec 010 work for guests with no new code path (FR-005). Postgres
allows many `NULL`s in a unique column, so the unique indexes on `googleId` and
`email` stay.

**Rejected**:
- A separate `Guest` table. Every student table would need a second owner
  column or a polymorphic key.
- Fake values such as `guest-<uuid>@invalid`. They would be personal-looking
  data that FR-020 forbids, and code could mistake them for real emails.

## R2 · `AuthUser` says who is a guest

**Decision**: `AuthUser` gains `isGuest: boolean`, and `email` and `name` become
`string | null`; they are `null` only for guests. The frontend shows «Invitado»
and a generic icon when `isGuest` is true.

**Why**: an honest type is what Principle I asks for. A `''` sentinel would
compile but hide the guest case. The frontend uses `name` for the avatar
initials and `email` in the menu, and both places change anyway.

**Rejected**: keeping `string` and sending `''`. It breaks silently wherever
code trusts the value.

## R3 · Sessions: the same cookie, 15 days that slide

**Decision**:
- A guest gets the usual `cg_session` JWT (`{ sub, ver }`), signed with the
  same secret, with a lifetime of 15 days (`GUEST_SESSION_DAYS`, default 15).
- `User.lastSeenAt` records the last use.
- `GET /api/auth/me`, which the SPA calls on every load, updates `lastSeenAt`
  and issues a fresh 15-day cookie for a guest when the last update is older
  than 1 hour. Google sessions keep `JWT_EXPIRES_IN` (7 days) with no renewal.

**Why**:
- FR-009 asks that a guest who uses the app at least every 15 days keeps the
  session. Renewing on each app load does that with one place to change.
- The 1-hour throttle keeps writes low, as the spec assumes.
- The guard stays read-only, so no other endpoint starts writing to the
  database or the response.

**Rejected**:
- Renewing in `JwtAuthGuard` on every request: a write per request and cookie
  handling inside a guard.
- A long fixed lifetime (for example 90 days): the token would outlive the
  deleted account. That is harmless but confusing, and it is still not sliding.

## R4 · Creating a guest and the per-address limit

**Decision**:
- **Endpoint**: `POST /api/auth/guest` is public.
- **Existing session**: if the request already carries a valid session (guest
  or Google), it returns that session with `200` and creates nothing (FR-003).
- **New guest**: otherwise it checks the limit, creates the guest, sets the
  cookie and answers `201`.
- **Limit**: an in-memory sliding window of 30 creations per address per hour
  (`GUEST_LIMIT_PER_HOUR`, default 30) answers `429` with «Se crearon muchas
  cuentas de invitado desde esta red. Espera unos minutos o entra con Google.».
  The counter holds only timestamps per address, is pruned as it goes, and is
  never written to the database (FR-020).
- **Client address**: comes from Express `req.ip` with `trust proxy` set from
  `TRUST_PROXY` (unset locally; in production, the number of proxy hops,
  checked in quickstart §4).

**Why**:
- The Tec network puts a whole class behind one address, so the limit must let
  about 30 in at once (SC-005) and still stop creation in bulk.
- One Render instance makes an in-memory limiter enough. This is the same
  reasoning as the portal pacer of spec 010.
- No new dependency.

**Rejected**:
- `@nestjs/throttler`: a new dependency for one route.
- A table of addresses: it stores personal data and makes writes.
- Trusting the left-most `X-Forwarded-For`: any client can fake it.

## R5 · Google sign-in from a guest session

**Decision**:
- **Cookie**: the Google callback still receives `cg_session`, because it is
  `SameSite=Lax` and Google's redirect is a top-level GET.
- **Strategy**: `GoogleStrategy` turns on `passReqToCallback`, reads the session
  and, if it belongs to a guest, passes the guest's id to
  `AuthService.signInWithGoogle(profile, guestId)`. That function runs in one
  transaction:
  1. **The Google account exists** (by `googleId`): merge the guest into it
     (R6), delete the guest and return the existing user. The redirect gets
     `?auth=merged`.
  2. **The Google account is new and a guest is present**: update the guest row
     in place (`googleId`, `email`, `name`, `photoUrl`, `isGuest = false`).
     That is the conversion: every row keeps pointing at the same id.
  3. **No guest**: same as today.
- **Email rules**: the rules of today (`EmailConflictError`) apply before
  anything is written.
- **Failure**: any error rolls back. The callback then redirects with
  `?auth=oauth_failed` and leaves the guest cookie as it was (FR-013, FR-014).

**Why**:
- Conversion in place is a single `UPDATE` and keeps every foreign key.
- The merge in one transaction makes FR-013 ("all or nothing") a database
  guarantee.
- `?auth=merged` is how the SPA knows to show the FR-012 toast, the same way
  it already reads `?auth=oauth_failed`.

**Rejected**:
- A separate `POST /auth/claim` after login: the guest cookie would be
  replaced before the claim could read it.
- Merging outside a transaction: a failure half-way would break FR-013.

## R6 · Merge rules

**Decision**, inside the R5 transaction, from guest `G` into account `A`:

| Data | Rule |
| --- | --- |
| Approved subjects | `createMany(skipDuplicates)` of G's rows with `userId = A` |
| Selected subjects | `createMany(skipDuplicates)` on `(userId, subjectId)` |
| Excluded professors | `createMany(skipDuplicates)` on the primary key |
| Saved schedules | `updateMany` G's schedules to `userId = A` (items follow) |
| Career | `A.planId ?? G.planId` |
| Hour range | A's pair if A has either bound set, else G's pair |

Then G is deleted, and the cascade drops its duplicate rows.

**Why**:
- Each rule is a set union, or a move for the saved schedules, so nothing of A
  changes (FR-011, SC-002).
- The data of other careers is merged too, because each row already belongs to
  its career through its subject (spec 010).
- The hour range is one setting, so it moves as a pair and is never mixed.

**Rejected**: renaming duplicate schedule names («(2)»). The spec keeps both names
as they are.

## R7 · Leaving guest mode

**Decision**: `DELETE /api/auth/guest` (session required) deletes the guest's
`User` row, whose cascade removes all its data, and clears the cookie (`204`).
It answers `403` for a Google account. `POST /api/auth/logout` stays as it is; the
frontend never offers it to guests. A guest who did log out is unreachable and
the cleanup removes it at 15 days.

**Why**: FR-016 deletes at once on an explicit action. A separate verb keeps
"log out" from ever deleting a Google account's data by mistake.

**Rejected**: making logout delete guests. A logout is idempotent and expected to
be harmless.

## R8 · The 15-day cleanup

**Decision**:
- **Service**: `GuestCleanupService.deleteInactive(now)` deletes users with
  `isGuest = true AND lastSeenAt < now − 15 days` in one `deleteMany`.
- **Production trigger**: `POST /api/guests/cleanup`, behind the existing
  `ScraperAccessGuard` (refresh key or admin session). The daily
  `refresh-catalog.yml` calls it right after waking the server and before the
  careers.
- **Local trigger**: an in-process `@Cron` runs it once a day.
- **Logging**: each run logs how many were deleted, never ids.

**Why**:
- In production the server sleeps, so only the workflow is reliable.
- Locally the cron is enough.
- One `deleteMany` with cascades is idempotent, so a missed day is caught by
  the next run (the edge case in the spec).
- The guard and key already exist, so nothing is added to the workflow's
  secrets.

**Rejected**:
- A separate workflow: more YAML for a call that takes a second.
- Deleting on guest creation: it would run at random times and could slow a
  student's first click.

## R9 · Constitution and admin access

**Decision**:
- **Constitution**: a PATCH amendment (1.1.1) adds one sentence to "Restricciones
  técnicas › Autenticación": guests of spec 011 use an anonymous session with
  the same JWT, without password or registration. It goes in the plan's PR.
- **Admin access**: `ScraperAdminGuard` already rejects a session whose email is
  not listed. A `null` email is never in the list, and a unit test makes that
  explicit (FR-006).

**Why**: the restriction says Google OAuth and no manual registration. A guest
has neither a password nor a registration, but the text should say so
explicitly rather than leave it to interpretation.

## R10 · Frontend shape

**Decision**:
- **Sign-in screen**: «Continuar como invitado» is a secondary button under
  Google. It calls `POST /auth/guest` through a new `startGuest()` in
  `AuthProvider`, which then loads the session as usual. A `429` shows the red
  alert of mockup 03.
- **`GuestNotice`**: rendered by `AppLayout` at the top of the sheet when
  `user.isGuest`. It can be closed; the closed state lives in memory, so the
  notice comes back on the next page load ("siguiente visita").
- **`TopBar`**: guests get the generic icon, «Invitado · Sin cuenta de Google»,
  the career, «Entrar con Google» (a link to `buildLoginUrl()`) and «Salir del
  modo invitado», which opens `LeaveGuestDialog`. This also works in
  `OnboardingLayout`.
- **`LeaveGuestDialog`**: built on `BottomSheet` in `modal` mode (spec 010). It
  offers «Cancelar», «Borrar y salir» (danger) and «Entrar con Google»
  (primary).
- **`SessionRoot`**: `?auth=merged` shows the toast «Agregamos lo que hiciste
  como invitado a tu cuenta.» and removes the parameter.
- **`PrivacyPage`**: gains the guest section (FR-021).
- **Wording**: no screen mentions 15 days or losing data (FR-008a).

**Why**: it matches the approved mockups and reuses `BottomSheet`, `ToastProvider`
and `PlanOptions` without new primitives.

## R11 · Delivery in PRs

**Decision**:
- **PR A**, backend guest sessions: schema and migration, shared contracts,
  create, renew, leave and cleanup, the workflow step, and the minimal
  frontend type fixes for nullable `email`/`name`.
- **PR B**, Google conversion and merge (backend).
- **PR C**, frontend: sign-in button, notice, menu, leave dialog, merge toast
  and privacy page.
- **PR D**, docs and closure.

PR A can ship alone: nothing offers guest mode until PR C. PR C needs A and B
in production.

**Why**: medium PRs per phase (memory `pr-sizing`). Splitting A and B keeps the
merge logic, the riskiest part, in a PR of its own with its own e2e tests.

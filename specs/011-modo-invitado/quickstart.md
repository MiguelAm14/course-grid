# Quickstart: validating «Modo invitado»

How to check that the feature works. Contracts:
[contracts/](./contracts/). Data: [data-model.md](./data-model.md).

## 1. Local setup

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend     # applies …_guest_users
npm run dev
```

Automated checks per PR:

```bash
npm run lint:check --workspace=backend && npm test --workspace=backend && npm run test:e2e --workspace=backend && npm run build --workspace=backend
npm run lint --workspace=frontend && npm test --workspace=frontend && npm run build --workspace=frontend
```

## 2. Guest sessions (US1, PR A)

1. **Create**: `curl -i -X POST localhost:3000/api/auth/guest` gives `201`,
   `Set-Cookie: cg_session=…` about 15 days ahead, and a body with
   `user.isGuest: true`, `email: null`, `name: null`, `plan: null` (FR-002).
2. **No second guest**: repeat with that cookie → `200`, same `user.id`
   (FR-003).
3. **Use**: with the cookie, `PUT /api/account/plan`, mark progress, select
   subjects, generate and save a schedule. Each works as for a Google account
   (FR-005).
4. **Admin refused**: `GET /api/scraper/status` with the guest cookie → `403`
   (FR-006).
5. **Sliding session**: set the guest's `lastSeenAt` to 2 hours ago in the
   database, call `GET /api/auth/me` → a new `Set-Cookie` and a later
   `expiresAt`, and `lastSeenAt` back to now (FR-009).
6. **Limit**: set `GUEST_LIMIT_PER_HOUR=3`, restart, then create 4 guests
   without cookies → the fourth gets `429` with the message of the contract
   (FR-004). Remove the variable afterwards.
7. **Leave**: `DELETE /api/auth/guest` with the cookie → `204`, cookie cleared,
   and the user and its rows are gone. With a Google session → `403` (FR-016).

## 3. Cleanup (US3, PR A)

1. Create three guests. Set `lastSeenAt` to 3 days ago, 16 days ago and 16 days
   ago, and convert the third to Google (or use a Google user with an old
   `lastSeenAt`).
2. `POST /api/guests/cleanup` with `X-Refresh-Key` → `{ "deleted": 1 }`. Only
   the 16-day guest is gone, with its rows (FR-017, FR-018).
3. Its old cookie on `GET /api/auth/me` → `401`; the SPA shows the sign-in
   screen without an error (FR-019).
4. Run it again → `{ "deleted": 0 }`.

## 4. Production checks (after PR A deploys)

1. **Address behind the proxy**: create a guest once and check the backend log.
   A debug line prints the address the limiter used, masked to its first two
   octets, and only while `GUEST_DEBUG_IP=true`. Set `TRUST_PROXY` to the
   number of hops that makes that address your own, then turn the debug line
   off.
2. **Cleanup from the workflow**: run `gh workflow run refresh-catalog.yml`. The
   summary shows «Invitados borrados: N» before the careers.

## 5. Keeping data with Google (US2, PR B)

Use a local Google client (see [docs/auth.md](../../docs/auth.md)).

1. **New account**: as a guest with a career, progress, selections and a saved
   schedule, choose «Entrar con Google» and sign in with an account never used
   in Course Grid. You land on Inicio with everything there. In the database,
   the same `User.id` now has `googleId` and `isGuest = false` (FR-010).
2. **Existing account**: with a Google account that already has data (career,
   range, a saved schedule), sign out. Become a guest, pick the same career and
   another one, add overlapping and new data, then sign in with that account.
   Check:
   - the toast «Agregamos lo que hiciste como invitado a tu cuenta.»;
   - union of approved subjects, selections and exclusions without duplicates;
   - every saved schedule of both;
   - the account's career and range unchanged;
   - the guest row deleted (FR-011, FR-012).
3. **Cancel**: as a guest, start «Entrar con Google» and cancel at Google → you
   are back as the same guest with everything (FR-014).
4. **Atomicity**: covered by the e2e test that forces a failure mid-merge
   (FR-013).

## 6. The screens (PR C)

Compare with the approved PNGs in memory `guest-mode-ui-mockups`, in light and
dark, at 1280 px and 390 px:

1. Sign-in with «Continuar como invitado» and no warning text (01, 02). With
   the limit lowered, the red alert (03).
2. The guest notice in Inicio and in Materias on a phone; closing it, moving
   between tabs (stays closed), reloading (comes back) (04, 05; FR-007).
3. The guest menu, also on the career picker (06; FR-008).
4. «Salir del modo invitado»: Cancelar keeps everything; «Borrar y salir»
   returns to sign-in and the account is gone (07; FR-015, FR-016).
5. The merge toast (08; FR-012).
6. `/privacidad` has the «Modo invitado» section with the 15 days (FR-021).
7. Search the frontend for «15 días» and «perder»: they appear only in
   `PrivacyPage` and the leave dialog (FR-008a).

## 7. After a week in production (closure)

- No guest older than 16 days since its last use:
  `SELECT count(*) FROM "User" WHERE "isGuest" AND "lastSeenAt" < now() - interval '16 days'`
  returns 0 (SC-003).
- Guest rows are a small part of the database (SC-006), and no guest row has a
  name or email (SC-007).

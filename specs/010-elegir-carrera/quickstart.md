# Quickstart: validating «Elegir carrera»

How to check that the feature works. Contracts:
[contracts/](./contracts/). Data: [data-model.md](./data-model.md).

## 1. Local setup

```bash
npm install
npm run db:up
npm run db:migrate --workspace=backend     # applies …_user_plan
npm run dev
```

For local runs, shorten the pacer in `apps/backend/.env`:
`SCRAPER_PORTAL_GAP_SECONDS=3` and `SCRAPER_PORTAL_JITTER_SECONDS=1`. Remove
them before measuring §2.3.

Automated checks per PR:

```bash
npm run lint:check --workspace=backend && npm test --workspace=backend && npm run test:e2e --workspace=backend && npm run build --workspace=backend
npm run lint --workspace=frontend && npm test --workspace=frontend && npm run build --workspace=frontend
```

## 2. Every career, carefully (US2, PR A)

1. **Career list**: refresh plan 1 (admin session or key). Then
   `GET /api/catalog/plans` lists 11 careers with names, ordered by name, and the
   10 not yet refreshed show `activeOfferings: 0` (FR-001, FR-002).
2. **Cache**: refresh plan 1 again without `force` → `cached: true`, answered at
   once, and no request to the portal in the log (FR-005).
3. **Pacing**, with the default 30 ± 10 s:
   1. Force-refresh three careers back to back from two terminals.
   2. In the backend log, the portal request timestamps are at least 20 s apart
      and requests never overlap (FR-006, FR-007, SC-003).
4. **Block**: the unit and e2e suites simulate 403, 429 and a challenge page on
   the second of three careers. Expect:
   - the run of that career ends `FAILED`, `PORTAL_BLOCKED`, HTTP 503;
   - no request for the third career;
   - `GET /api/scraper/status?plan=<code>` shows `errorCode: PORTAL_BLOCKED`
     (FR-008, FR-009, SC-004).

## 3. Production refresh (after PR A is deployed)

1. In GitHub → Actions → «Refresh catalog» → Run workflow, set `force` to on.
2. The step summary lists the 11 careers. Each one reads «actualizada (N grupos)»,
   and the run takes about 6–8 minutes (FR-010).
3. `GET https://course-grid-rde6.onrender.com/api/catalog/plans` returns the 11
   with `activeOfferings > 0` and today's `lastSuccessAt`.
4. Delete the `SCRAPER_PLANS` variable from the repository settings; it is no
   longer read.
5. Optional, read-only: the Neon database size stays well under 50 MB (SC-007).
6. **SC-002 check**: for 9 days, every career has a successful run at least every
   3 days (step summaries of the daily runs).

## 4. Choosing a career (US1, PR B + C)

1. **New account**: sign in with an account that has no data.
   - «¿Qué carrera estudias?» appears with the 11 careers, their codes and group
     counts.
   - The tabs are switched off and «Continuar» is disabled.
   - The account menu signs out (FR-012).
2. Pick Ingeniería Industrial → «Continuar».
   - Inicio shows «INGENIERÍA INDUSTRIAL» over the title and «Oferta de
     Industrial actualizada el …».
   - Mi avance and Materias show only Industrial's subjects (FR-013a, FR-014).
3. Generate a schedule and save it.
4. Sign out, sign in from another browser: there is no picker, and the account is
   on Industrial (US1 scenario 3).
5. **Existing user** (production after deploy, or a local copy seeded with
   plan 1 data): goes straight to the app on Sistemas with every piece of
   data (FR-019, SC-006).
6. **Career without groups**: with a local DB where one career has no offerings,
   pick it.
   - The grey notice reads «Aún no hay grupos cargados para <carrera>.».
   - It is not red (FR-015).

## 5. Changing a career (US3, PR D)

1. On Industrial, with progress, two selected subjects, one excluded professor
   and one saved schedule, open the account menu.
   - The «Carrera» section shows Industrial.
   - «Cambiar carrera» opens the list (a dialog on desktop, a bottom sheet on a
     phone).
   - The current career is marked «Actual».
2. Pick Mecatrónica → «Cambiar a Mecatrónica».
   - The toast reads «Ahora ves Ingeniería Mecatrónica.» with «Deshacer».
   - The tabs reload with `LoadingLine`.
   - No Industrial data shows, and the counters are Mecatrónica's (FR-013b,
     FR-014, FR-017).
3. The hour range is unchanged (FR-018).
4. Change back to Industrial. Progress, selections, exclusion and saved schedule
   are exactly as before (FR-016, SC-005).
5. Change again and press «Deshacer» within 6 s: the account is back on the
   previous career.

## 6. UI against the mockups

Compare each screen with the approved PNGs in the memory folder
`mockups/010-elegir-carrera/` with Playwright, in light and dark and at desktop
and phone widths:

- onboarding;
- account menu;
- change dialog and sheet;
- no-groups notice and toast;
- Inicio with the career.

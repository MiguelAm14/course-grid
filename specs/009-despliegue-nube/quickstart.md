# Quickstart: validating the deployment

These steps prove the phase works end to end. `<web>` is the static site's
public URL and `<api>` is the web service's. Commands use `gh` and `curl` from
any machine. The step-by-step setup itself lives in `docs/deployment.md`
(PR C).

## 1. Gate: portal from a cloud network (before any code)

1. Push a branch with a throwaway workflow that runs on `push`:

   ```bash
   curl -sS -A "Mozilla/5.0" --max-time 60 https://apps2.itlalaguna.edu.mx/horarios/login.aspx | grep -c __VIEWSTATE
   ```

2. Expected: the job succeeds and prints `1` or more.
3. If the request times out or is refused: **stop**, and report to the product
   owner (FR-001). Delete the branch either way.

## 2. Local checks after PR A

```bash
npm run lint:check --workspace=backend
npm test --workspace=backend
npm run test:e2e --workspace=backend
npm run build --workspace=backend
```

With `SCRAPER_REFRESH_KEY` set in `apps/backend/.env`, and the backend running:

```bash
curl -i http://localhost:3000/api/health
curl -i -X POST http://localhost:3000/api/scraper/refresh -H "Content-Type: application/json" -H "X-Refresh-Key: $KEY" -d '{"ddlPlan":"1"}'
curl -i -X POST http://localhost:3000/api/scraper/refresh -H "Content-Type: application/json" -H "X-Refresh-Key: wrong" -d '{"ddlPlan":"1"}'
```

Expected:

1. `200 {"status":"ok"}` with `Cache-Control: no-store`.
2. `200` with `cached: true` if the cache is fresh.
3. `401`.

## 2b. One-time catalog copy (FR-001a)

After the first deploy has run `migrate deploy` on Neon, copy the catalog tables
listed in [data-model.md](./data-model.md), data only, from the local database to
Neon. The exact commands go in `docs/deployment.md`. Then check:

- `GET https://<web>.onrender.com/api/catalog/plans` lists plan `1`;
- Neon has no rows in `User`.

## 3. Real gate: refresh from Render (after PR B and the Blueprint)

This step waits until the portal loads again in a browser. Until then, the app
runs as a private trial on the copied catalog.

1. Create the Blueprint from `render.yaml`, fill in the secrets
   ([data-model.md](./data-model.md)), and wait for both services to go live.
2. Set the GitHub secret and variables. Then run the workflow by hand:

   ```bash
   gh workflow run refresh-catalog.yml -f force=true
   gh run watch
   ```

3. Expected: the job is green, and its summary shows plan `1` refreshed with
   several hundred groups. If it fails with a portal error, run it once more.
   If it fails again, **stop** and report to the product owner (R1).
4. If it passes, set the repository variable `SCRAPER_SCHEDULE_ENABLED=true`.
   Only then may the app be announced to students.

## 4. Sign-in and same site

On a phone and on a computer, in Chrome, Firefox, Safari (iPhone) and an
incognito window (SC-005):

1. Open `https://<web>.onrender.com/schedules` while signed out. The login page
   appears.
2. Sign in with Google. You return to Horarios, signed in.
3. In the browser's developer tools, the `cg_session` cookie belongs to
   `<web>.onrender.com`. There is no cookie for `<api>`.
4. Reload and move between tabs. The session holds.
5. Mark progress, choose subjects and save a schedule. Sign in on the other
   device: everything is there (FR-005).

If step 2 or 3 fails, the rewrite is not passing the redirect or the cookie.
Switch to the R2 fallback (the backend serves the SPA).

## 5. Cold start

1. Leave the app without traffic for 20 min.
2. Open `https://<web>.onrender.com`.
3. Expected: «Cargando…» at once. After about 5 s, the line about waking the
   server. The app is ready in under 2 min (SC-002), with no blank page and no
   error.

## 6. Scheduled refresh and cache window

1. Right after §3, run `gh workflow run refresh-catalog.yml` (no `force`). The
   summary says the cache is fresh, and the portal is not contacted (FR-009).
2. Set the secret to a wrong value and run it again. The job fails with `401`
   (FR-011). Restore the secret.
3. Over the next 9 days, check the Actions tab. There is one run per day. Every
   third day one of them refreshed, and the others found the cache fresh. None
   failed two days in a row (SC-003, SC-004).

## 7. Deploy and migrations

1. Merge any change to `main`. Render redeploys both services without manual
   steps (FR-015).
2. In the web service's build log, the last step is `prisma migrate deploy`,
   ending with `No pending migrations to apply.` or the list of applied
   migrations (FR-016).

## 8. Quotas

At the end of the first month, check the free quota usage:

- Render: workspace usage page;
- Neon: project usage page.

Both stay under their limits (SC-007).

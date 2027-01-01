# Course Grid — Schedule Generator

Web app that generates valid student schedules. Pick your courses, set the hours you want classes in and the professors to skip, and the algorithm returns every valid combination with **no time conflicts**. In Horarios you can then refine the options: sort them, limit the free hours, set times aside, drop or pin a group, and allow an overlap in the extra hour of a long class.

[![CI](https://github.com/MiguelAm14/course-grid/actions/workflows/ci.yml/badge.svg)](https://github.com/MiguelAm14/course-grid/actions/workflows/ci.yml)

**Live:** <https://course-grid-rde6.onrender.com> (Render + Neon, free plans).
The first visit after a while may take about a minute while the server wakes up.

## Monorepo Structure

Uses **npm workspaces** with strict TypeScript.

```
course-grid/
├── apps/
│   ├── backend/    # NestJS API (scraper, schedule engine, auth)
│   └── frontend/   # React + Vite SPA
├── packages/
│   └── shared/     # Shared TypeScript interfaces/contracts
└── package.json    # Workspaces + concurrently orchestration
```

- **`apps/backend`** — NestJS. The API and the schedule combination engine.
- **`apps/frontend`** — React + Vite. The user interface.
- **`packages/shared`** — Shared TypeScript contracts between backend and frontend.

## Specs and Documentation

- **Feature specs** — [`specs/`](specs/README.md), written with
  [Spec Kit](https://github.com/github/spec-kit). The project constitution lives
  in [`.specify/memory/constitution.md`](.specify/memory/constitution.md).
- **Database** — [docs/database.md](docs/database.md).
- **Authentication** — [docs/auth.md](docs/auth.md): Google sign-in and guest
  mode (try the app without an account and keep it by signing in later).
- **Web scraper** — [docs/web-scraper.md](docs/web-scraper.md).
- **Deployment** — [docs/deployment.md](docs/deployment.md): Render, Neon,
  Google OAuth, the refresh workflow and the free quotas.

## Requirements

- Node.js 20.19+, 22.12+ or 24+ (Prisma 7 requirement)
- npm 10+
- Docker Desktop (PostgreSQL runs in a container)

## Setup

From the repo root:

```bash
# 1. Create the local environment file
cp apps/backend/.env.example apps/backend/.env

# 2. Install all workspaces at once
npm install

# 3. Start PostgreSQL
npm run db:up

# 4. Apply the database migrations
npm run db:migrate --workspace=backend
```

On PowerShell, use `Copy-Item apps/backend/.env.example apps/backend/.env`
instead of `cp`.

See [docs/database.md](docs/database.md) for the schema, conventions and the
full list of database commands.

## Run Everything at Once

Make sure PostgreSQL is running (`npm run db:up`), then from the repo root:

```bash
npm run dev
```

This uses **concurrently** to start backend and frontend in parallel:

```json
"dev": "concurrently \"npm run start:dev --workspace=backend\" \"npm run dev --workspace=frontend\""
```

- **Backend** → NestJS in watch mode.
- **Frontend** → Vite dev server.

One command runs both services with auto-reload.

## Scraper Cache and Catalog

Course Grid serves the 11 careers of the portal. Each student picks theirs the
first time they sign in and can change it from the account menu; the data of
every career is kept. The backend keeps the academic catalog of all of them in
PostgreSQL. The first manual refresh
seeds it and the hourly scheduler keeps it fresh (24 h TTL). In production a
daily GitHub Actions workflow triggers the refresh instead, with a 70 h TTL and
the `X-Refresh-Key` header, one career at a time with a 30 s ± 10 s pause between
portal requests (see [docs/deployment.md](docs/deployment.md) and
[docs/web-scraper.md](docs/web-scraper.md)). The refresh and
status endpoints require an authenticated administrator: a valid session (JWT
in the `cg_session` cookie or an `Authorization: Bearer <jwt>` header) whose
email is listed in `SCRAPER_ADMIN_EMAILS`.

Add the scraper settings to `apps/backend/.env` (see `.env.example`):

```dotenv
SCRAPER_ADMIN_EMAILS=admin@example.com
SCRAPER_CACHE_TTL_HOURS=24
SCRAPER_REFRESH_ENABLED=true
SCRAPER_RETRY_ATTEMPTS=3
SCRAPER_STALE_RUN_MINUTES=15
```

Log in through the UI and copy the `cg_session` cookie (or use its JWT value)
to call the endpoints (`ddlPlan` is the portal's plan code, as in
`https://apps3.itlalaguna.edu.mx/horarios/?plan=a`):

```bash
curl -X POST http://localhost:3000/api/scraper/refresh \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{"ddlPlan":"a"}'
```

Send `"force": true` to ignore the cache. On PowerShell:

```powershell
$headers = @{ Authorization = "Bearer <jwt>" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/scraper/refresh `
  -Headers $headers -ContentType 'application/json' -Body '{"ddlPlan":"a"}'
```

Status and catalog reads:

```bash
curl -H "Authorization: Bearer <jwt>" \
  "http://localhost:3000/api/scraper/status?plan=a"
curl http://localhost:3000/api/catalog/plans
curl "http://localhost:3000/api/catalog/offerings?plan=a"
```

See [docs/web-scraper.md](docs/web-scraper.md) for the full behavior and
[docs/database.md](docs/database.md) for the persistence rules.

## Per-Workspace Scripts

```bash
# Backend
npm run start:dev --workspace=backend   # dev with watch
npm test --workspace=backend            # vitest
npm run test:e2e --workspace=backend    # vitest e2e (requires PostgreSQL)
npm run lint --workspace=backend

# Database
npm run db:up                           # start PostgreSQL
npm run db:down                         # stop PostgreSQL
npm run db:logs                         # follow PostgreSQL logs
npm run db:reset                        # DESTROYS the volume and starts fresh
                                        # (run db:migrate again afterwards)
npm run db:migrate --workspace=backend  # create/apply local migrations
npm run db:deploy --workspace=backend   # apply migrations in production
npm run db:status --workspace=backend   # migration status
npm run db:studio --workspace=backend   # Prisma Studio

# Frontend
npm run dev --workspace=frontend        # Vite dev server
npm run build --workspace=frontend      # production build
npm run lint --workspace=frontend
```

## Stack

| Layer      | Tech                          |
| ---------- | ----------------------------- |
| Language   | TypeScript (strict)           |
| Frontend   | React + Vite                  |
| Backend    | NestJS                        |
| Auth       | Google OAuth 2.0 (JWT)        |
| Data       | Web scraper with cache        |
| Database   | PostgreSQL 17 + Prisma ORM 7  |
| Local DB   | Docker Compose                |
| Hosting    | Render (API + static site), Neon PostgreSQL 18 |
| Monorepo   | npm workspaces + concurrently |
| Testing    | Vitest                        |

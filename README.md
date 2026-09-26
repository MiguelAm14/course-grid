# Course Grid — Schedule Generator

Web app that generates valid student schedules. Pick your courses, apply filters (professors and shifts), and the algorithm returns every valid combination with **no time conflicts**. 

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

## Requirements

- Node.js 20+
- npm 10+

## Setup

From the repo root (installs all workspaces at once):

```bash
npm install
```

## Run Everything at Once

From the repo root:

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

## Per-Workspace Scripts

```bash
# Backend
npm run start:dev --workspace=backend   # dev with watch
npm test --workspace=backend            # vitest
npm run lint --workspace=backend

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
| Monorepo   | npm workspaces + concurrently |
| Testing    | Vitest                        |

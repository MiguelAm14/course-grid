# Backend — Course Grid API

NestJS service for the Course Grid schedule generator. Handles the academic data scraper, the schedule combination engine, and Google OAuth authentication.

## Stack

- NestJS 12 (`@nestjs/platform-express`)
- TypeScript (strict), ES modules (`"type": "module"`)
- Vitest for unit and e2e tests

## Module System

The project runs as native ESM with `module`/`moduleResolution` set to `nodenext` (`tsconfig.json`). Relative imports **must include the `.js` extension**, even in `.ts` source files:

```ts
import { AppModule } from './app.module.js';
```

## Scripts

```bash
npm run start:dev     # watch mode (used by the root `npm run dev`)
npm run start         # single run
npm run start:debug   # watch + debugger
npm run start:prod    # run compiled output from dist/
npm run build         # nest build
npm run lint          # eslint --fix
npm run format        # prettier
```

## Testing

Tests use **Vitest** (not Jest). The `test` globals are enabled, so `describe`, `it`, and `expect` are available without imports.

```bash
npm run test          # unit tests (*.spec.ts)
npm run test:watch
npm run test:cov      # coverage via @vitest/coverage-v8
npm run test:e2e      # vitest.config.e2e.ts
```

Config: `vitest.config.ts` resolves the `tsconfig.json` path aliases through `vite-tsconfig-paths`.

## Runtime

Entry point is `src/main.ts`. The HTTP port comes from `process.env.PORT`, defaulting to `3000`:

```ts
await app.listen(process.env.PORT ?? 3000);
```

## Structure

```
src/
├── main.ts            # bootstrap
├── app.module.ts      # root module
├── app.controller.ts
└── app.service.ts
```

- `nest-cli.json` sets `sourceRoot: src` and deletes `dist/` on each build.
- `tsconfig.build.json` is used for production builds.

## Conventions

- Keep NestJS code decoupled from the frontend. API contracts live in `packages/shared`.
- No business logic in controllers; delegate to providers/services.

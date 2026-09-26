# Frontend — Course Grid

React + Vite SPA for the Course Grid schedule generator. Lets students pick courses, apply filters, and view generated schedules.

## Stack

- React 19 + Vite 8
- TypeScript in **bundler mode** with `react-jsx`
- ESLint with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`

## Scripts

```bash
npm run dev       # Vite dev server (used by the root `npm run dev`)
npm run build     # tsc -b && vite build
npm run preview   # preview the production build
npm run lint      # eslint
```

## Structure

```
src/
├── main.tsx        # entry point (createRoot + StrictMode)
├── App.tsx         # root component
├── App.css         # root component styles
├── index.css       # global styles
└── assets/         # images and static assets
```

## TypeScript Conventions

The app compiler options (`tsconfig.app.json`) enforce:

- `strict`-style checks plus `noUnusedLocals` and `noUnusedParameters`.
- `verbatimModuleSyntax: true` — import types explicitly with `import type { Foo } from '...'`.
- `allowImportingTsExtensions: true` — imports include the extension, e.g. `import App from './App.tsx'`.
- `moduleResolution: "bundler"`.

## Shared Contracts

API types and interfaces are imported from `packages/shared`, never duplicated from the backend.

## Config

- `vite.config.ts` registers `@vitejs/plugin-react`.
- `index.html` at the app root contains the `#root` mount node.
- `tsconfig.json` references `tsconfig.app.json` (app code) and `tsconfig.node.json` (Vite config).

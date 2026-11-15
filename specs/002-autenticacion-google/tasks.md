---
description: "Task list for US-02: autenticación con Google OAuth"
---

# Tasks: Autenticación con Google OAuth

**Input**: Design documents from `/specs/002-autenticacion-google/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar y el plan define unit + e2e + frontend. Los tests se escriben antes de
la implementación correspondiente.

**Organization**: tareas agrupadas por historia de usuario (P1 → P2 → P3). US2 y
US3 usan la sesión emitida en la fase fundacional y se prueban con JWT sembrados,
sin depender de la UI de login.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**: US1 (inicio de sesión), US2 (cierre de sesión), US3 (protección de rutas)
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- Backend: `apps/backend/src/`, tests e2e en `apps/backend/test/`
- Frontend: `apps/frontend/src/`
- Contratos compartidos: `packages/shared/src/`
- Migraciones: `apps/backend/prisma/migrations/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dependencias, contratos, variables de entorno y migración que usan
las tres historias.

- [x] T001 Agregar a `apps/backend/package.json` las dependencias `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-google-oauth20` y `cookie-parser`, más los tipos de desarrollo `@types/cookie-parser` y `@types/passport-google-oauth20`; ejecutar `npm install`.
- [x] T002 [P] Agregar a `apps/frontend/package.json` `react-router-dom` y el tooling de pruebas (`vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom`), crear `apps/frontend/vitest.config.ts` (entorno `jsdom`, `src/**/*.test.{ts,tsx}`) y el script `test`.
- [x] T003 [P] Crear `packages/shared/src/auth.ts` con `Shift`, `AuthUser`, `AuthSessionResponse` y `AuthRedirectError` según `contracts/shared-types.md`; re-exportarlos desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.
- [x] T004 [P] Actualizar `apps/backend/.env.example` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `FRONTEND_URL`, `COOKIE_SECURE`, `SCRAPER_ADMIN_EMAILS`; quitar `SCRAPER_ADMIN_TOKEN`) y crear `apps/frontend/.env.example` con `VITE_API_URL`.
- [x] T005 Agregar `tokenVersion Int @default(0)` a `User` en `apps/backend/prisma/schema.prisma`, generar la migración `add_user_token_version` con `npm run db:migrate --workspace=backend` y verificar `db:validate` + `db:status` + `prisma generate`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: configuración, servicio de autenticación, guards, estrategia de
Google y wiring del módulo.
**⚠️ CRITICAL**: ninguna historia puede implementarse hasta completar esta fase.

- [x] T006 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/auth/auth.config.spec.ts`: valores por defecto (`JWT_EXPIRES_IN=7d`, `FRONTEND_URL=http://localhost:5173`, callback local), `COOKIE_SECURE` derivado de `NODE_ENV` y error claro si falta `JWT_SECRET`.
- [x] T007 Implementar `apps/backend/src/auth/auth.config.ts` con `loadAuthConfig(config: ConfigService)` y `isGoogleConfigured()` (considera vacío o placeholder `your-…`), hasta que T006 pase.
- [x] T008 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/auth/auth.service.spec.ts` con Prisma mockeado: alta en el primer login, reutilización por `googleId`, actualización de nombre/foto/correo, `EmailConflictError` si el correo pertenece a otro `googleId`, perfil inválido sin escrituras, claims `sub`/`ver`, validación de token (expirado, versión distinta, usuario inexistente) e incremento de `tokenVersion` en logout.
- [x] T009 Implementar `apps/backend/src/auth/auth.service.ts` hasta que T008 pase; incluir mapeo a `AuthUser` (sin `googleId` ni `tokenVersion`) y `expiresAt` derivado del claim `exp`.
- [x] T010 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/auth/guards/jwt-auth.guard.spec.ts`: token desde cookie `cg_session`, desde `Authorization: Bearer`, ausente (`401`), mal firmado/expirado (`401`), usuario inexistente (`401`) y `ver` desactualizado (`401`); caso válido adjunta `request.user`.
- [x] T011 Implementar `apps/backend/src/auth/guards/jwt-auth.guard.ts` y `apps/backend/src/auth/decorators/current-user.decorator.ts`, hasta que T010 pase.
- [x] T012 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/auth/strategies/google.strategy.spec.ts` y `apps/backend/src/auth/guards/google-auth.guard.spec.ts`: mapeo del perfil de Google, rechazo de perfil sin correo, `503` cuando Google no está configurado, generación de `state` + cookie en el inicio y comparación del `state` en el callback (válido, ausente y distinto).
- [x] T013 Implementar `apps/backend/src/auth/strategies/google.strategy.ts` y `apps/backend/src/auth/guards/google-auth.guard.ts` hasta que T012 pase; usar `crypto.randomUUID()` y cookie `cg_oauth_state` de 5 minutos.
- [x] T014 [P] Escribir los tests unitarios (fallando) de `apps/backend/src/auth/auth.controller.spec.ts`: `/auth/google` redirige y responde `503` sin configuración; callback exitoso emite `cg_session`, borra `cg_oauth_state` y redirige a `/profile`; callback fallido redirige a `/?auth=oauth_failed`; `/auth/me` devuelve `AuthSessionResponse`; `/auth/logout` responde `204` y limpia la cookie.
- [x] T015 Implementar `apps/backend/src/auth/auth.controller.ts` (`GET /auth/google`, `GET /auth/google/callback`, `GET /auth/me`, `POST /auth/logout`) hasta que T014 pase; usar `failureRedirect` hacia `${FRONTEND_URL}/?auth=oauth_failed` y registrar `EMAIL_CONFLICT` sin exponer detalles.
- [x] T016 Crear `apps/backend/src/auth/auth.module.ts` (Passport, `JwtModule.registerAsync`, providers y exports de `AuthService`/`JwtAuthGuard`), registrarlo en `apps/backend/src/app.module.ts` y actualizar `apps/backend/src/main.ts` con `cookieParser()` y CORS `{ origin: FRONTEND_URL, credentials: true }`.

**Checkpoint**: login, sesión, logout y guards listos. Las historias pueden comenzar.

---

## Phase 3: User Story 1 - Inicio de sesión con Google (Priority: P1) 🎯 MVP

**Goal**: el alumno se autentica con Google, queda registrado la primera vez y
llega a su perfil con una sesión válida.

**Independent Test**: iniciar sesión con una cuenta de Google, verificar una sola
fila en `User` y `GET /api/auth/me` con la cookie emitida; repetir el login y
comprobar que no se duplica el usuario.

### Tests for User Story 1

- [ ] T017 [P] [US1] Crear `apps/backend/test/fixtures/auth.fixture.ts` (usuario de prueba, JWT firmado y limpieza) y `apps/backend/test/auth.e2e-spec.ts`: primer login crea el usuario, segundo login reutiliza el mismo `id`, el perfil se actualiza, `/auth/me` responde `200` con `AuthSessionResponse` y `401` sin cookie.
- [ ] T018 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/auth/AuthProvider.test.tsx`: estado inicial `loading`, sesión anónima tras `401`, sesión autenticada con `/auth/me` `200` y `login()` navegando a `${VITE_API_URL}/auth/google`.
- [ ] T019 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/pages/HomePage.test.tsx`: el botón "Iniciar sesión con Google" es visible sin sesión y muestra el mensaje de error con `?auth=oauth_failed`.

### Implementation for User Story 1

- [ ] T020 [US1] Implementar `apps/frontend/src/lib/api.ts` con `API_URL` desde `VITE_API_URL` (default `http://localhost:3000/api`) y `credentials: 'include'`; implementar `apps/frontend/src/auth/AuthProvider.tsx` hasta que T018 pase.
- [ ] T021 [US1] Implementar `apps/frontend/src/pages/HomePage.tsx` hasta que T019 pase, con el botón de Google como acción principal y el resto de la landing.
- [ ] T022 [US1] Implementar `apps/frontend/src/pages/ProfilePage.tsx`, `apps/frontend/src/auth/ProtectedRoute.tsx` y las rutas de `apps/frontend/src/App.tsx` + `main.tsx` (`/` y `/profile`), con `apps/frontend/src/App.test.tsx` cubriendo que la ruta protegida redirige a `/` sin sesión y muestra el perfil con sesión.
- [ ] T023 [US1] Validar T017–T022 en verde: `npm test --workspace=frontend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend` y los escenarios 1–4 de `quickstart.md` (el login real requiere credenciales de Google).

**Checkpoint**: US1 funcional (login, alta automática, perfil y sesión persistente).

---

## Phase 4: User Story 2 - Cierre de sesión (Priority: P2)

**Goal**: el alumno cierra sesión y su token deja de ser válido de inmediato.

**Independent Test**: con una cookie de sesión válida, llamar
`POST /api/auth/logout`, verificar `204`, cookie eliminada y que la cookie anterior
recibe `401` en `/api/auth/me`.

### Tests for User Story 2

- [ ] T024 [P] [US2] Extender `apps/backend/test/auth.e2e-spec.ts` (fallando) con logout: `204`, `Set-Cookie` que expira `cg_session`, cookie anterior rechazada (`401`), `tokenVersion` incrementado, segundo logout sin sesión también `204`.
- [ ] T025 [P] [US2] Escribir los tests (fallando) del botón "Cerrar sesión" en `apps/frontend/src/pages/ProfilePage.test.tsx`: llama a `POST /auth/logout`, limpia la sesión y vuelve a `/`.

### Implementation for User Story 2

- [ ] T026 [US2] Asegurar en `AuthService`/`AuthController` el incremento atómico de `tokenVersion` y el borrado de la cookie (`maxAge: 0`) hasta que T024 pase.
- [ ] T027 [US2] Implementar el cierre de sesión en `AuthProvider` y `ProfilePage` hasta que T025 pase; al terminar, la ruta protegida debe dejar de mostrar el perfil.
- [ ] T028 [US2] Validar T024–T027 en verde y los escenarios 5–6 de `quickstart.md` (logout, sesión expirada con `JWT_EXPIRES_IN` corto).

**Checkpoint**: US1 + US2 funcionan de forma independiente.

---

## Phase 5: User Story 3 - Protección de rutas privadas (Priority: P3)

**Goal**: solo una sesión válida accede a datos privados; el scraper queda
protegido por sesión + allowlist de administradores.

**Independent Test**: solicitar `/api/auth/me` y los endpoints de scraper sin
sesión (`401`), con sesión de alumno (`403` en scraper) y con sesión de
administrador (`200`); un token expirado o de un usuario eliminado devuelve `401`.

### Tests for User Story 3

- [ ] T029 [P] [US3] Extender `apps/backend/src/auth/guards/jwt-auth.guard.spec.ts` (fallando) con token expirado, usuario eliminado, `tokenVersion` distinta, cookie ausente pero `Bearer` presente y token con `sub` inexistente.
- [ ] T030 [P] [US3] Reescribir los tests (fallando) de `apps/backend/src/scraper/guards/scraper-admin.guard.spec.ts`: `503` sin `SCRAPER_ADMIN_EMAILS`, `403` para un correo fuera de la lista, `401` sin `request.user` y `200` para un administrador (comparación sin distinguir mayúsculas).
- [ ] T031 [P] [US3] Actualizar `apps/backend/test/scraper-refresh.e2e-spec.ts` y `apps/backend/test/scrape-status.e2e-spec.ts` (fallando) para usar JWT de administrador: sin sesión `401`, alumno `403`, admin `200`; eliminar el header del token estático.

### Implementation for User Story 3

- [ ] T032 [US3] Ajustar `apps/backend/src/auth/guards/jwt-auth.guard.ts` hasta que T029 pase y documentar en el código que el `userId` solo se toma de `request.user`.
- [ ] T033 [US3] Reemplazar `adminToken` por `adminEmails: string[]` en `apps/backend/src/scraper/scraper.config.ts` y reescribir `apps/backend/src/scraper/guards/scraper-admin.guard.ts` para usar `request.user.email` + `SCRAPER_ADMIN_EMAILS`, hasta que T030 pase.
- [ ] T034 [US3] Aplicar `@UseGuards(JwtAuthGuard, ScraperAdminGuard)` en `apps/backend/src/scraper/scraper.controller.ts`, importar `AuthModule` en `apps/backend/src/scraper/scraper.module.ts` y eliminar `SCRAPER_ADMIN_TOKEN` de la configuración.
- [ ] T035 [US3] Validar T031–T034 en verde y los escenarios 9–10 de `quickstart.md` (401/403/200, Bearer y cookie, aislamiento entre usuarios).

**Checkpoint**: las tres historias funcionan y son verificables por separado.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: documentación, CI y validación final.

- [ ] T036 [P] Crear `docs/auth.md` con el flujo OAuth, cookies, `tokenVersion`, variables de entorno, allowlist de scraper, pruebas y limitaciones (una sesión activa, `SameSite`, revocación desde Google).
- [ ] T037 [P] Actualizar `docs/database.md` con `User.tokenVersion`, su semántica, la migración `add_user_token_version` y la regla de que no se exponen tokens.
- [ ] T038 [P] Actualizar `docs/web-scraper.md`: quitar `SCRAPER_ADMIN_TOKEN`, documentar JWT + `SCRAPER_ADMIN_EMAILS`, ejemplos con cookie y `Bearer`, y los códigos `401`/`403`/`503`.
- [ ] T039 [P] Actualizar `README.md` y `apps/frontend/README.md` con las variables nuevas, `VITE_API_URL`, los comandos de login/logout y el enlace a `docs/auth.md`.
- [ ] T040 Agregar a `.github/workflows/ci.yml` las variables `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FRONTEND_URL` y `SCRAPER_ADMIN_EMAILS` para el job de backend, y el paso `npm test --workspace=frontend` en el job de frontend.
- [ ] T041 Ejecutar los escenarios de `quickstart.md` y registrar el resultado en la descripción del PR (el login real con Google se valida manualmente; el resto debe quedar automatizado o reproducible).
- [ ] T042 Verificación final: `npm run build:shared`, `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend`, `npm run build --workspace=backend`, `npm run lint --workspace=frontend`, `npm test --workspace=frontend`, `npm run build --workspace=frontend`, `npm run db:validate --workspace=backend` y `npm run db:status --workspace=backend`.
- [ ] T043 [P] Actualizar la tabla de subtareas de `specs/002-autenticacion-google/spec.md` (US-02.1–US-02.10) y el estado en `specs/README.md` al cerrar la feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** las tres historias.
- **US1 (Phase 3)**: depende de Foundational.
- **US2 (Phase 4)**: depende de Foundational (emisión de sesión); se prueba con JWT sembrados, sin exigir la UI de login.
- **US3 (Phase 5)**: depende de Foundational y de `JwtAuthGuard` (T011).
- **Polish (Phase 6)**: depende de las historias que se quieran entregar.

### User Story Dependencies

- **US1 (P1)**: sin dependencias de otras historias. Entrega el MVP.
- **US2 (P2)**: usa la sesión y el `tokenVersion` de la fase fundacional; no depende de la UI de US1.
- **US3 (P3)**: usa `JwtAuthGuard`; los endpoints de scraper son su caso de prueba, pero no depende de US1/US2.

### Key task dependencies

- T007 ← T004; T009 ← T003, T005, T007; T011 ← T008; T013 ← T007, T009; T015 ← T009, T013; T016 ← T015.
- T017 ← T016; T020 ← T003, T018; T021 ← T019; T022 ← T020.
- T026 ← T009, T015; T027 ← T020, T022.
- T033 ← T011, T016; T034 ← T033; T035 ← T031, T034.

### Parallel Opportunities

- Setup: T002, T003 y T004 en paralelo; T005 puede correr en paralelo con T002–T004.
- Foundational: T006, T008, T010, T012 y T014 (tests) en paralelo; luego T007, T009, T011, T013 y T015.
- US1: T017, T018 y T019 en paralelo (test-first); luego T020–T022.
- US2: T024 y T025 en paralelo; luego T026–T027.
- US3: T029, T030 y T031 en paralelo; luego T032–T034.

---

## Parallel Example: User Story 1

```text
# Tests en paralelo (antes de implementar la UI)
Task: "e2e de alta/sesión en apps/backend/test/auth.e2e-spec.ts"
Task: "Tests de AuthProvider en apps/frontend/src/auth/AuthProvider.test.tsx"
Task: "Tests de HomePage en apps/frontend/src/pages/HomePage.test.tsx"

# Implementación posterior
Task: "api.ts + AuthProvider"
Task: "HomePage con el botón de Google"
Task: "ProfilePage + ProtectedRoute + rutas"
```

## Parallel Example: User Story 2

```text
Task: "e2e de logout e invalidación en apps/backend/test/auth.e2e-spec.ts"
Task: "Tests del botón Cerrar sesión en apps/frontend/src/pages/ProfilePage.test.tsx"
```

## Parallel Example: User Story 3

```text
Task: "Tests de expiración/versión en jwt-auth.guard.spec.ts"
Task: "Tests de allowlist en scraper-admin.guard.spec.ts"
Task: "e2e de scraper con JWT admin/no-admin"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup) y T005 (migración).
2. Completar Phase 2 (Foundational) — sin esto no hay sesión.
3. Completar Phase 3 (US1).
4. **STOP and VALIDATE**: T023 y escenarios 1–4 de `quickstart.md`.
5. Demostrar login, alta automática y perfil protegido.

### Incremental Delivery

1. Setup + Foundational → auth base lista.
2. US1 → login con Google, alta automática y perfil (MVP).
3. US2 → logout con revocación real.
4. US3 → rutas privadas protegidas y scraper con JWT + allowlist.
5. Cada historia agrega valor sin romper las anteriores.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Los e2e requieren PostgreSQL migrado (`DATABASE_URL`) y `JWT_SECRET` definido en el entorno de pruebas; **nunca** llaman a Google.
- El login real con Google requiere las credenciales de US-02.1/02.2; sin ellas, `/auth/google` debe responder `503` sin romper el arranque.
- Verificar que los tests fallen antes de implementar (T006, T008, T010, T012, T014, T018, T019, T024, T025, T029, T030, T031).
- Commit después de cada tarea o grupo lógico; usar IDs `US-02.x` en el mensaje cuando aplique.
- No se persisten tokens ni códigos de autorización; los logs nunca incluyen cookies ni secretos.
- Al cerrar, actualizar la spec y `specs/README.md` (T043).

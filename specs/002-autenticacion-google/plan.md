# Implementation Plan: Autenticación con Google OAuth

**Branch**: `002-autenticacion-google` | **Date**: 2026-11-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-autenticacion-google/spec.md`

## Summary

Implementar el inicio de sesión con Google sobre el backend NestJS y el frontend
React existentes. El plan agrega: OAuth 2.0 con `passport-google-oauth20`, alta
automática del usuario en su primer acceso, sesión **JWT stateless** transportada
en una cookie `HttpOnly`, cierre de sesión con revocación real (nuevo campo
`User.tokenVersion`), protección de rutas privadas y la sustitución del guard
temporal `ScraperAdminGuard` (token estático) por `JwtAuthGuard` + allowlist de
correos administradores. En el frontend se reemplaza la plantilla de Vite por una
pantalla pública con el botón de Google, un perfil protegido y el cierre de
sesión.

El esquema Prisma requiere **una migración**: agregar `User.tokenVersion` para
invalidar tokens al cerrar sesión sin introducir una tabla de sesiones.

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, `@nestjs/config`, `@nestjs/jwt` (nuevo), `@nestjs/passport` (nuevo), `passport` (nuevo), `passport-google-oauth20` (nuevo), `cookie-parser` (nuevo), Prisma 7 + `@prisma/adapter-pg`; frontend React 19 + Vite 8 + `react-router-dom` (nuevo). Testing: Vitest 4, `@nestjs/testing`, `supertest`; frontend `vitest` + `jsdom` + `@testing-library/react` (nuevos).

**Storage**: PostgreSQL 17. Nueva columna `User.tokenVersion` (migración versionada). La sesión es un JWT firmado; **no** se agrega tabla de sesiones ni caché externa.

**Testing**: unitarias con Vitest (Nest y React), e2e de backend con `supertest` contra PostgreSQL real. El flujo con Google **no** se llama en CI: se prueba con perfiles simulados y JWT firmados con el secreto de pruebas.

**Target Platform**: Servidor Linux (CI/producción) y navegadores modernos; Windows para desarrollo.

**Project Type**: Aplicación web dentro de un monorepo npm (`apps/backend`, `apps/frontend`, `packages/shared`).

**Performance Goals**: login completo < 30 s (SC-001); el guard JWT agrega como máximo una consulta a `User` por petición privada; lecturas del catálogo siguen sin autenticación.

**Constraints**: una sola instancia del backend; frontend y API en el mismo sitio (cookie `SameSite=Lax`); sin roles ni restricción de dominio; sin contraseñas; credenciales de Google Cloud son un prerequisito externo; sesión de 7 días configurable.

**Scale/Scope**: cientos de alumnos, 4 endpoints de autenticación, 2 pantallas nuevas y 2 endpoints de scraper re-protegidos.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `AuthUser`/`AuthSessionResponse` se declaran en `packages/shared`; se compilan antes de tocar backend y frontend; sin `any`. | **PASS** |
| II. Límites del monorepo | OAuth, JWT, persistencia y guards viven en `apps/backend`; el frontend solo consume HTTP y contratos compartidos. | **PASS** |
| III. Alcance MVP y simplicidad | Se usa Passport (ya previsto en la spec) + JWT; no hay tabla de sesiones, refresh tokens, roles ni Redis. El guard de scraper se reescribe, no se agrega un sistema de permisos. | **PASS** |
| IV. Datos versionados y trazables | Una migración versionada (`add_user_token_version`) + actualización de `docs/database.md`. No se editan migraciones previas. | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios y e2e de backend, tests de frontend, lint y build de ambos workspaces; CI en verde. El flujo real con Google se valida manualmente según `quickstart.md`. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La allowlist de
correos administradores se registra en *Complexity Tracking* porque introduce una
distinción operativa mínima (administrador vs. alumno) que la spec no contempla,
pero es necesaria para no dejar el refresco del catálogo abierto a cualquier
usuario autenticado.

## Project Structure

### Documentation (this feature)

```text
specs/002-autenticacion-google/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: entidades, JWT y transiciones
├── quickstart.md        # Fase 1: validación end-to-end
├── contracts/
│   ├── openapi.yaml     # Contrato HTTP de autenticación
│   └── shared-types.md  # Tipos que se agregan a packages/shared
├── checklists/          # (opcional, generado por /speckit.checklist)
└── tasks.md             # Fase 2: generado por /speckit.tasks
```

### Source Code (repository root)

```text
apps/backend/
├── src/
│   ├── auth/
│   │   ├── auth.config.ts                 # env: Google, JWT, cookie y frontend
│   │   ├── auth.service.ts                # alta de usuario, emisión/validación de JWT, logout
│   │   ├── auth.controller.ts             # /auth/google, /callback, /me, /logout
│   │   ├── auth.module.ts                 # Passport, JwtModule y exports
│   │   ├── auth.config.spec.ts
│   │   ├── auth.service.spec.ts
│   │   ├── auth.controller.spec.ts
│   │   ├── strategies/google.strategy.ts
│   │   ├── strategies/google.strategy.spec.ts
│   │   ├── guards/google-auth.guard.ts    # state OAuth en cookie + fail-closed
│   │   ├── guards/google-auth.guard.spec.ts
│   │   ├── guards/jwt-auth.guard.ts       # cookie o Bearer + lookup de usuario
│   │   ├── guards/jwt-auth.guard.spec.ts
│   │   └── decorators/current-user.decorator.ts
│   ├── app.module.ts                      # registra AuthModule
│   ├── main.ts                            # cookie-parser + CORS con credenciales
│   └── scraper/
│       ├── scraper.config.ts              # reemplaza adminToken por adminEmails
│       ├── scraper.module.ts              # importa AuthModule
│       ├── scraper.controller.ts          # JwtAuthGuard + ScraperAdminGuard
│       ├── guards/scraper-admin.guard.ts  # allowlist por correo autenticado
│       └── guards/scraper-admin.guard.spec.ts
├── test/
│   ├── fixtures/auth.fixture.ts           # usuario de prueba + JWT firmado
│   ├── auth.e2e-spec.ts                   # sesión, expiración, logout y aislamiento
│   ├── scraper-refresh.e2e-spec.ts        # actualizado a JWT + allowlist
│   └── scrape-status.e2e-spec.ts          # actualizado a JWT + allowlist
└── prisma/
    ├── schema.prisma                      # User.tokenVersion
    └── migrations/<timestamp>_add_user_token_version/migration.sql

packages/shared/src/
├── auth.ts                                # AuthUser, AuthSessionResponse, Shift
└── index.ts                               # re-exporta auth.ts

apps/frontend/
├── .env.example                           # VITE_API_URL
├── vitest.config.ts                       # entorno jsdom
├── src/
│   ├── main.tsx                           # BrowserRouter + AuthProvider
│   ├── App.tsx                            # rutas públicas y protegidas
│   ├── App.test.tsx                       # redirección de la ruta protegida
│   ├── App.css                            # estilos mínimos de auth
│   ├── lib/api.ts                         # fetch con credentials: 'include'
│   ├── auth/AuthProvider.tsx              # sesión, login, logout
│   ├── auth/ProtectedRoute.tsx            # redirección si no hay sesión
│   ├── auth/AuthProvider.test.tsx
│   ├── pages/HomePage.tsx                 # botón "Iniciar sesión con Google"
│   ├── pages/HomePage.test.tsx
│   ├── pages/ProfilePage.tsx              # perfil + cerrar sesión
│   └── pages/ProfilePage.test.tsx
└── package.json                           # react-router-dom + tooling de tests

.github/workflows/ci.yml                   # env de auth + tests de frontend
docs/auth.md                               # nuevo: flujo, cookies, env y operación
docs/database.md                           # User.tokenVersion y migración
docs/web-scraper.md                        # auth de los endpoints de scraper
README.md                                  # variables y comandos de auth
```

**Structure Decision**: se agrega un dominio `auth/` en el backend (config,
servicio, estrategia, guards y controlador) siguiendo la organización por dominio
de `catalog/` y `scraper/`. El frontend pasa de una sola pantalla a un layout
mínimo con router, proveedor de sesión y dos páginas. Los contratos nuevos viven
en `packages/shared/src/auth.ts` y se compilan antes de backend y frontend.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Sesión JWT stateless en cookie `HttpOnly`** (`cg_session`): el backend firma
   el token tras el callback de Google; el navegador no puede leerlo desde
   JavaScript. El guard acepta también `Authorization: Bearer` para e2e y
   herramientas.
2. **Revocación con `User.tokenVersion`**: el JWT lleva `ver`; el guard lo compara
   con la base en cada petición. Logout incrementa la versión e invalida las
   sesiones del usuario (modelo de una sesión activa por usuario en el MVP).
3. **Google con `passport-google-oauth20`**; la verificación de JWT se hace con
   `@nestjs/jwt` en un guard propio, porque hay que extraer el token de la cookie
   y validar la existencia del usuario de todas formas.
4. **State OAuth en cookie `HttpOnly` de 5 minutos**, validado en el callback;
   evita login CSRF sin requerir sesiones de servidor.
5. **Alta por `googleId`**: primer acceso crea el usuario; los siguientes
   actualizan nombre/foto. Si el correo ya pertenece a otro `googleId`, se rechaza
   (`EMAIL_CONFLICT`) y se registra en el log; no se crean registros parciales.
6. **Configuración fail-closed**: sin `JWT_SECRET` la app no arranca (error claro);
   sin credenciales de Google válidas, `/auth/google` responde `503` sin romper el
   resto del backend. Esto permite trabajar en otras features antes de configurar
   Google Cloud.
7. **Redirecciones al frontend**: éxito → `${FRONTEND_URL}/profile`; cancelación o
   fallo → `${FRONTEND_URL}/?auth=oauth_failed`. La cookie solo se emite si el
   usuario quedó validado y persistido.
8. **Reemplazo del token estático**: los endpoints de scraper usan
   `JwtAuthGuard` + `ScraperAdminGuard` con `SCRAPER_ADMIN_EMAILS` (lista
   separada por comas, fail-closed). Se elimina `SCRAPER_ADMIN_TOKEN`.
9. **Frontend con `react-router-dom`** y `AuthProvider`: al montar consulta
   `/auth/me`; `ProtectedRoute` redirige a `/` si no hay sesión; el login es una
   navegación completa a `/auth/google` (no `fetch`).
10. **Pruebas sin Google real**: unitarias del servicio/estrategia/guards y e2e
    con JWT firmados y usuarios sembrados; el flujo real se valida manualmente en
    `quickstart.md`.

## Complexity Tracking

> Se completa porque la allowlist de administradores introduce una distinción
> operativa que la spec no menciona.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Allowlist de correos administradores (`SCRAPER_ADMIN_EMAILS`) para el refresco/estado del scraper | US-02.9 reemplaza el token estático temporal; sin una distinción, cualquier alumno autenticado podría disparar scraping y exponer el portal a abuso. | Dejar el token estático: incumple el plan de US-01, que prometió reemplazarlo por JWT en US-02.9. Permitir a cualquier usuario autenticado: convierte un endpoint de operación en una acción de usuario y expone el portal. Un sistema de roles en base: sobredimensionado para un MVP sin roles. |

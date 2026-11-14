# Research: Autenticación con Google OAuth

**Feature**: `002-autenticacion-google` | **Date**: 2026-11-14

Decisiones técnicas para implementar US-02 sobre NestJS 12 + React 19. Cada
decisión incluye la alternativa evaluada y el motivo del descarte.

## R1. Transporte de la sesión: JWT en cookie `HttpOnly`

- **Decision**: tras el callback de Google, el backend firma un JWT y lo envía en
  una cookie `cg_session` con `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` en
  producción. La duración por defecto es **7 días** (`JWT_EXPIRES_IN`). El
  frontend hace las peticiones con `credentials: 'include'`.
- **Rationale**: FR-012 exige que la sesión sobreviva a recargas y SC-004/FR-007
  exigen un manejo seguro de la identidad. Una cookie `HttpOnly` no es accesible
  desde JavaScript, a diferencia de `localStorage`, y evita adjuntar el token
  manualmente en cada petición.
- **Alternatives considered**:
  - **JWT en `localStorage` + `Authorization: Bearer`**: expuesto a XSS y obliga
    a que el frontend gestione el ciclo del token.
  - **Sesión de servidor con `express-session` + store**: agrega una tabla/storage
    y estado; no aporta sobre JWT + `tokenVersion` para este alcance.
  - **Cookie firmada de Passport sin JWT**: contradice la restricción técnica de
    la constitución (Google OAuth + JWT).

## R2. Revocación en logout: `User.tokenVersion`

- **Decision**: el JWT incluye el claim `ver`. El guard compara `ver` con
  `User.tokenVersion` (nuevo campo `Int @default(0)`). `POST /auth/logout`
  incrementa `tokenVersion` y borra la cookie. Un token con una versión anterior
  se rechaza con `401`.
- **Rationale**: un JWT es válido hasta expirar; borrar la cookie no invalida un
  token copiado. FR-008/SC-006 exigen que la sesión deje de ser válida de
  inmediato. El campo es la solución más pequeña que logra revocación real.
- **Alternatives considered**:
  - **Tabla `Session`**: permite varias sesiones y revocación individual, pero
    agrega modelo, migración, limpieza y consultas; YAGNI para el MVP.
  - **TTL corto + refresh token rotativo**: más seguro, pero duplica endpoints y
    complejidad sin requisito que lo exija.
  - **Blacklist en memoria**: se pierde al reiniciar y no funciona con varias
    instancias.
- **Consecuencia**: en el MVP, cerrar sesión en un dispositivo invalida todas las
  sesiones del usuario. Se documenta en `docs/auth.md`.

## R3. Passport para Google y guard JWT propio

- **Decision**: usar `@nestjs/passport` + `passport-google-oauth20` para el flujo
  OAuth. Para verificar la sesión, un `JwtAuthGuard` propio con `@nestjs/jwt`
  extrae el token de la cookie (o de `Authorization: Bearer`) y carga el usuario.
- **Rationale**: la subtarea heredada US-02.3 pide `passport-google-oauth20` y
  Passport ya resuelve el baile de redirects/código de autorización. En cambio,
  `passport-jwt` exigiría un extractor personalizado de cookie y de todos modos
  habría que consultar `User` para validar existencia y `tokenVersion`; hacerlo
  directo con `JwtService` reduce una dependencia y es más fácil de testear.
- **Alternatives considered**:
  - **`passport-jwt`**: agrega `passport-jwt` + tipos para un flujo que cabe en
    ~50 líneas y requiere la misma consulta a la base.
  - **OAuth manual con `axios`**: evita Passport pero contradice la subtarea
    US-02.3 y obliga a reimplementar el intercambio de código.
  - **Guard global**: el catálogo es público y `/auth/google` no puede exigir
    sesión; se aplica por controlador.

## R4. State OAuth sin sesiones de servidor

- **Decision**: al iniciar `/auth/google` se genera un `state` aleatorio
  (`crypto.randomUUID()`), se guarda en la cookie `cg_oauth_state` (`HttpOnly`,
  `SameSite=Lax`, 5 minutos, `Path=/api/auth`) y se envía a Google. El callback
  compara `req.query.state` contra la cookie en tiempo constante y la elimina.
  Sin coincidencia → `401` y redirección de error.
- **Rationale**: protege contra login CSRF sin introducir `express-session`.
  Passport permite pasar `state` como string por petición y validarlo en un guard
  propio.
- **Alternatives considered**:
  - **`state: true` de Passport**: usa `req.session`; no hay sesiones de servidor.
  - **Omitir `state`**: aceptable en demos, pero permite fijar una sesión ajena;
    el costo de implementarlo es bajo.

## R5. Alta y actualización del usuario

- **Decision**: `AuthService.validateGoogleUser(profile)`:
  1. busca por `googleId`; si existe, actualiza `name`, `photoUrl` y (si no hay
     conflicto) `email`;
  2. si no existe, busca por `email`; si el correo pertenece a otro `googleId`,
     lanza `EmailConflictError` (se registra y el login falla);
  3. si no hay conflicto, crea el usuario con `googleId`, `email`, `name` y
     `photoUrl`.
  El perfil se valida antes de escribir: sin `id`, sin correo o sin nombre no se
  crea nada.
- **Rationale**: FR-003/FR-004 exigen alta automática sin duplicados. Usar
  `googleId` como identidad estable evita duplicar cuentas si Google cambia el
  correo; el conflicto de correo se rechaza en lugar de fusionar cuentas.
- **Alternatives considered**:
  - **`upsert` por `email`**: fusionaría dos identidades de Google distintas y
    podría entregar datos de una cuenta a otra.
  - **Crear siempre un usuario nuevo**: viola FR-004 y rompe los datos por
    usuario.
  - **No actualizar el perfil**: el nombre/foto quedarían obsoletos; actualizar es
    una escritura trivial.

## R6. Política de cookie, CORS y CSRF

- **Decision**:
  - cookie `cg_session`: `httpOnly`, `sameSite: 'lax'`, `secure` cuando
    `COOKIE_SECURE=true` o `NODE_ENV=production`, `path: '/'`, `maxAge` igual a
    `JWT_EXPIRES_IN`;
  - CORS en `main.ts`: `origin: FRONTEND_URL` (no `*`) y `credentials: true`;
  - `cookie-parser` habilitado globalmente;
  - los endpoints que cambian estado usan `POST` y el navegador solo envía la
    cookie desde el origen permitido.
- **Rationale**: `SameSite=Lax` bloquea el envío en peticiones cross-site no
  navegacionales, lo que cubre el riesgo básico de CSRF; no hay formularios
  externos ni endpoints destructivos en este alcance.
- **Alternatives considered**:
  - **`SameSite=None`**: necesario solo si frontend y API están en sitios
    distintos; se documenta como limitación y no se adopta por defecto.
  - **Tokens CSRF por formulario**: complejidad sin endpoints sensibles de
    escritura de datos de usuario en US-02.
  - **CORS abierto**: impediría enviar cookies de forma segura y permitiría
    llamadas desde cualquier origen.

## R7. Duración y semántica de expiración

- **Decision**: `JWT_EXPIRES_IN=7d` por defecto. `exp` lo valida `JwtService`;
  cualquier token expirado, mal firmado o con `ver` desactualizado produce `401`
  con un mensaje genérico. El frontend trata cualquier `401` como sesión ausente y
  redirige a `/`.
- **Rationale**: 7 días cubre el uso académico sin pedir login cada clase;
  SC-003 exige rechazo del 100% de sesiones inválidas y expiradas.
- **Alternatives considered**:
  - **15 minutos + refresh**: más seguro pero agrega endpoints y estado.
  - **Sesión eterna**: incumple el escenario de sesión expirada.

## R8. Configuración fail-closed

- **Decision**: `JWT_SECRET` es obligatorio: si falta, la aplicación falla al
  arrancar con un mensaje explícito (igual que hoy ocurre sin `DATABASE_URL`).
  Las credenciales de Google son opcionales para arrancar: si
  `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` están vacíos o tienen el placeholder
  de `.env.example`, `GET /auth/google` responde `503 AUTH_NOT_CONFIGURED` y el
  resto de la API sigue operativa.
- **Rationale**: permite desarrollar el scraper y el catálogo antes de crear el
  proyecto en Google Cloud (US-02.1/02.2), sin dejar el login abierto ni romper el
  arranque.
- **Alternatives considered**:
  - **Exigir credenciales al arrancar**: bloquea todo el backend hasta configurar
    Google Cloud.
  - **Ignorar la falta de configuración**: el flujo fallaría de forma confusa en
    Google con un `redirect_uri_mismatch`.

## R9. Contratos compartidos

- **Decision**: agregar `packages/shared/src/auth.ts` con `Shift`, `AuthUser`,
  `AuthSessionResponse` y `AuthRedirectError`; re-exportarlos desde
  `packages/shared/src/index.ts` y compilar antes de backend/frontend.
- **Rationale**: Principio I. `AuthUser` es la proyección pública de `User`
  (sin `googleId` ni `tokenVersion`); backend y frontend comparten la forma exacta.
- **Alternatives considered**:
  - **Definir tipos en cada workspace**: prohibido por la constitución.
  - **Exponer el modelo Prisma**: filtra la persistencia al frontend.

## R10. Protección de rutas y allowlist de scraper

- **Decision**: `JwtAuthGuard` en `/auth/me`, `/auth/logout` (opcional) y en los
  endpoints de scraper. Los endpoints de scraper agregan `ScraperAdminGuard`, que
  compara `request.user.email` con `SCRAPER_ADMIN_EMAILS` (lista separada por
  comas, comparación sin distinguir mayúsculas). Sin allowlist configurada →
  `503` (fail-closed); autenticado pero no autorizado → `403`. El catálogo
  (`/catalog/*`) sigue público.
- **Rationale**: cierra la deuda de US-01 (token estático) sin implementar roles
  en base; es una lista operativa de una variable de entorno.
- **Alternatives considered**:
  - **Mantener `SCRAPER_ADMIN_TOKEN`**: contradice el plan de US-01 y obliga a
    manejar dos mecanismos.
  - **Cualquier usuario autenticado**: expone el portal a scraping abusivo.
  - **Rol `isAdmin` en `User`**: una migración y un sistema de permisos para un
    único operador; YAGNI.

## R11. Aislamiento de datos

- **Decision**: el guard adjunta `request.user` con la identidad verificada. Las
  rutas privadas obtienen el `userId` **solo** de ese objeto (decorador
  `@CurrentUser()`); nunca del cuerpo, query o parámetros. Las consultas de datos
  por usuario deben filtrar por ese `userId`.
- **Rationale**: FR-011/SC-005 exigen que un usuario no acceda a datos de otro.
  La regla es verificable en revisión y aplicable a US-03–US-06.
- **Alternatives considered**:
  - **Confiar en IDs enviados por el cliente**: permite IDOR.
  - **Autorización por recurso**: se hará en cada historia cuando existan los
    recursos; hoy no hay datos de usuario expuestos.

## R12. Flujo del frontend

- **Decision**:
  - `AuthProvider` consulta `GET /auth/me` al montar; estados `loading`,
    `authenticated`, `anonymous`.
  - `login()` navega a `${VITE_API_URL}/auth/google` (navegación completa, no
    `fetch`), porque el navegador debe seguir el redirect de Google.
  - `logout()` hace `POST /auth/logout`, limpia el estado y vuelve a `/`.
  - `ProtectedRoute` redirige a `/` si el estado es `anonymous`.
  - `HomePage` muestra el botón y el mensaje de error de `?auth=oauth_failed`.
  - `ProfilePage` muestra nombre, correo y foto, y el botón de cerrar sesión.
- **Rationale**: el patrón más simple que cumple FR-001, FR-006, FR-008 y FR-012
  sin almacenar el token en JavaScript.
- **Alternatives considered**:
  - **SPA con popup + postMessage**: más frágil (bloqueadores de popups) y no
    evita el redirect.
  - **Guardar el token en el estado**: la cookie `HttpOnly` lo hace innecesario.

## R13. Pruebas

- **Decision**:
  - **Unitarias backend**: `auth.config`, `AuthService` (alta/reuso/conflicto,
    claims, validación, logout), `JwtAuthGuard` (cookie/Bearer, ausente, expirado,
    usuario inexistente, versión), `GoogleAuthGuard` (state, 503),
    `GoogleStrategy` (mapeo de perfil, conflicto) y `ScraperAdminGuard`.
  - **e2e backend**: usuarios sembrados + JWT firmados con el secreto de pruebas;
    `/auth/me`, expiración, logout y rutas de scraper con admin/no-admin. El
    cliente de Google nunca se invoca.
  - **Frontend**: Vitest + jsdom + Testing Library; `fetch` mockeado; se prueban
    botón de login, redirección de ruta protegida, perfil y logout.
  - **Manual**: el flujo real con Google se valida con `quickstart.md` y
    credenciales reales.
- **Rationale**: cumple el Principio V sin depender de un proveedor externo en CI.
- **Alternatives considered**:
  - **E2E real contra Google**: credenciales, consentimiento y red externa hacen
    el pipeline frágil e inseguro.
  - **Solo pruebas manuales**: no cubre regresiones de guards ni de sesión.

## R14. Migración y documentación

- **Decision**: agregar `User.tokenVersion Int @default(0)` en
  `schema.prisma` y generar la migración `add_user_token_version` con
  `prisma migrate dev`. Actualizar `docs/database.md` (campo, semántica y comando)
  y crear `docs/auth.md` con el flujo, cookies, variables y operación. No se
  modifican migraciones anteriores.
- **Rationale**: Principio IV. El campo es la única modificación de esquema de la
  feature; el resto de las entidades ya existe (`User`, `SavedSchedule`, etc.).
- **Alternatives considered**:
  - **No persistir versión**: impide revocar la sesión al cerrar sesión.
  - **Agregar `Session`**: ver R2.

## R15. Observabilidad

- **Decision**: `Logger` de Nest con contexto `Auth` para registrar inicio de
  login, alta de usuario (solo ID interno y correo enmascarado), conflictos,
  logout y fallos de OAuth. **Nunca** se registran tokens, códigos de
  autorización, cookies ni secretos.
- **Rationale**: diagnóstico suficiente sin filtrar credenciales.
- **Alternatives considered**: trazas/métricas: infraestructura que el MVP no
  necesita.

## R16. Compatibilidad con US-01

- **Decision**: se elimina `SCRAPER_ADMIN_TOKEN` de la configuración, `.env.example`
  y documentación; se actualizan los e2e de `scraper-refresh` y `scrape-status`
  para usar JWT de un usuario administrador. Las rutas y respuestas del scraper no
  cambian, solo el esquema de seguridad.
- **Rationale**: el contrato de negocio de US-01 se conserva; cambia únicamente la
  autenticación, tal como se prometió en su plan.
- **Alternatives considered**:
  - **Aceptar ambos mecanismos**: duplica superficie de ataque y configuración.
  - **Dejar el token estático**: incumple la deuda declarada en US-01.

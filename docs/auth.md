# Autenticación

Course Grid identifica a cada alumno con **Google OAuth 2.0** y mantiene la
sesión con un **JWT** transportado en una cookie `HttpOnly`. No se almacenan
contraseñas ni existe registro manual.

## Stack

| Pieza | Tecnología |
| --- | --- |
| Proveedor de identidad | Google OAuth 2.0 (cuenta de Google) |
| Estrategia | `passport-google-oauth20` vía `@nestjs/passport` |
| Sesión | JWT firmado con HS256 (`JWT_SECRET`) |
| Revocación | `User.tokenVersion` (columna versionada en PostgreSQL) |
| Cookie | `cg_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción) |
| Protección de rutas | `JwtAuthGuard` (cookie o `Authorization: Bearer`) |

## Variables de entorno

Definidas en `apps/backend/.env.example`:

| Variable | Default | Propósito |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | — | Client ID de Google Cloud. Vacío → `/auth/google` responde `503`. |
| `GOOGLE_CLIENT_SECRET` | — | Client Secret de Google Cloud. |
| `GOOGLE_CALLBACK_URL` | `http://localhost:3000/api/auth/google/callback` | Redirect URI registrada en Google. |
| `JWT_SECRET` | — (obligatorio) | Secreto para firmar/verificar los JWT. La app no arranca sin él. |
| `JWT_EXPIRES_IN` | `7d` | Duración de la sesión (`ms`, `s`, `m`, `h`, `d`). |
| `FRONTEND_URL` | `http://localhost:5173` | Origen del SPA (CORS y redirecciones). |
| `COOKIE_SECURE` | `false` (true en producción) | Marca la cookie `Secure` (requiere HTTPS). |
| `SCRAPER_ADMIN_EMAILS` | — | Correos (separados por coma) que pueden usar los endpoints de scraper. |
| `GUEST_SESSION_DAYS` | `15` | Vida de la sesión de un invitado y días sin uso tras los que se borra. |
| `GUEST_LIMIT_PER_HOUR` | `30` | Invitados que una misma dirección de red puede crear por hora. |
| `TRUST_PROXY` | — | Saltos de proxy que Express debe creer (`req.ip`). Ver [deployment.md](./deployment.md). |
| `GUEST_DEBUG_IP` | `false` | `true` registra la dirección que ve el límite, enmascarada, para elegir `TRUST_PROXY`. |

## Flujo

```text
1. GET  /api/auth/google            → genera `state` → cookie cg_oauth_state (5 min) → 302 a Google
2. Google → GET /api/auth/google/callback?code=…&state=…
     ├─ state inválido → 401
     ├─ usuario cancela → 302 ${FRONTEND_URL}/?auth=oauth_failed
     └─ perfil válido
          ├─ crea/actualiza User (googleId, email, name, photoUrl)
          ├─ firma JWT { sub, ver }
          ├─ set-cookie cg_session
          └─ 302 ${FRONTEND_URL}/ (Inicio)
3. GET  /api/auth/me               → usuario de la sesión (AuthSessionResponse)
4. POST /api/auth/logout           → tokenVersion + 1, borra la cookie, 204
```

## Endpoints

| Método | Ruta | Seguridad | Resultado |
| --- | --- | --- | --- |
| `GET` | `/api/auth/google` | pública | Redirige a Google o `503` sin credenciales |
| `GET` | `/api/auth/google/callback` | pública (valida `state`) | Emite la sesión y redirige al frontend |
| `GET` | `/api/auth/me` | `JwtAuthGuard` | `{ user, expiresAt }` o `401`. `user.plan` es la clave de la carrera de la cuenta o `null` |
| `PUT` | `/api/account/plan` | `JwtAuthGuard` | Elige o cambia la carrera (`{ plan }` → `{ plan }`); `404` si la clave no existe, `400` si es inválida |
| `POST` | `/api/auth/logout` | ninguna (idempotente) | Revoca la sesión y borra la cookie |
| `POST` | `/api/auth/guest` | pública | Crea un invitado y su sesión (`201`), reutiliza una sesión válida (`200`) o responde `429` por el límite |
| `DELETE` | `/api/auth/guest` | `JwtAuthGuard` | Borra al invitado y todos sus datos (`204`); `403` si la cuenta es de Google |
| `POST` | `/api/guests/cleanup` | `X-Refresh-Key` o administrador | Borra a los invitados sin uso (`{ deleted }`) |

## Carrera de la cuenta

La carrera (`User.planId`) no viaja en el JWT: la guardia lee al usuario de la
base en cada petición y `AuthUser.plan` sale de ahí, así que un cambio se ve de
inmediato. Los endpoints del alumno (avance, preferencias, generación y
guardados) usan siempre la carrera de la sesión y nunca la que mande el cliente;
una cuenta sin carrera recibe `409 «Elige tu carrera primero.»`.

## Modo invitado

Un invitado es un `User` con `isGuest = true` y sin `googleId`, `email` ni
`name` (la restricción `User_identity_check` exige esos tres datos a todo lo que
no sea invitado). No guarda ningún dato personal ni la dirección de red.

- **Sesión**: el mismo JWT y la misma cookie `cg_session`, pero con
  `GUEST_SESSION_DAYS` de vida. Es deslizante: `GET /auth/me` pone al día
  `lastSeenAt` y renueva la cookie cuando el último uso tiene más de una hora.
  Las cuentas de Google nunca se renuevan ni se tocan ahí.
- **Límite**: `POST /auth/guest` cuenta las creaciones por `req.ip` en una
  ventana deslizante de una hora (`GUEST_LIMIT_PER_HOUR`), en memoria del
  proceso. Detrás del proxy de Render hay que declarar `TRUST_PROXY`; sin él
  todos los visitantes comparten la dirección del proxy.
- **Administración**: un invitado no tiene correo, así que nunca coincide con
  `SCRAPER_ADMIN_EMAILS` y los endpoints de scraper le responden `403`.
- **Entrar con Google desde un invitado**: la cookie del invitado viaja al
  callback (`SameSite=Lax`, navegación de nivel superior) y
  `GoogleStrategy` (`passReqToCallback`) se la pasa a
  `AuthService.signInWithGoogle(perfil, guestId)`, que corre en una sola
  transacción:
  - **cuenta de Google nueva**: la fila del invitado pasa a ser esa cuenta (mismo
    `id`, mismos datos, `isGuest = false`);
  - **cuenta existente**: se fusiona. Avance, materias elegidas y profesores
    excluidos se unen sin duplicados, los horarios guardados se mueven a la
    cuenta, la carrera y el rango de horas de la cuenta se conservan (los del
    invitado solo llenan lo que esté vacío) y el invitado se borra. El callback
    redirige a `/?auth=merged`;
  - **correo de otra identidad o cualquier error**: nada cambia, el invitado
    sigue como estaba y el callback redirige a `/?auth=oauth_failed`.
- **Salir**: `DELETE /auth/guest` borra la fila y, por cascada, todo lo suyo.
- **Limpieza**: `GuestCleanupService.deleteInactive` borra a los invitados con
  `lastSeenAt` anterior a `GUEST_SESSION_DAYS`. En producción la dispara el paso
  «Delete inactive guests» del workflow diario (`POST /guests/cleanup`); en
  local, un `@Cron` a las 4:00.

## Cookie de sesión

- **Nombre**: `cg_session`.
- **Atributos**: `HttpOnly` (no accesible desde JS), `SameSite=Lax`,
  `Secure` cuando `COOKIE_SECURE=true` o `NODE_ENV=production`, `Path=/`,
  expira con el JWT.
- El frontend envía la cookie con `fetch(..., { credentials: 'include' })`.
- Los endpoints privados también aceptan `Authorization: Bearer <jwt>` para
  `curl` y herramientas.

## Revocación

El JWT lleva `ver` (`User.tokenVersion`). Cada `POST /auth/logout` incrementa la
versión, de modo que **todos** los tokens anteriores del usuario quedan
inválidos, aunque no hayan expirado. En el MVP, cerrar sesión en un dispositivo
cierra la sesión en todos.

## Aislamiento de datos

`JwtAuthGuard` adjunta `request.auth` con el usuario verificado. Las rutas
privadas obtienen la identidad únicamente de ese objeto (decoradores
`@CurrentUser()` / `@CurrentSession()`); nunca del cuerpo o la query.

## Endpoints de scraper (administradores)

`POST /api/scraper/refresh` y `GET /api/scraper/status` exigen sesión JWT y que
el correo esté en `SCRAPER_ADMIN_EMAILS`:

| Situación | Código |
| --- | --- |
| Sin sesión válida | `401` |
| Sesión de un correo fuera de la lista | `403` |
| `SCRAPER_ADMIN_EMAILS` vacía | `503` |

## Configuración de Google Cloud

1. Crea un proyecto en Google Cloud Console → APIs & Services → Credentials.
2. Crea una credencial **OAuth client ID** de tipo *Web application*.
3. Registra la redirect URI (debe coincidir con `GOOGLE_CALLBACK_URL`):
   `http://localhost:3000/api/auth/google/callback`.
4. Copia `Client ID` y `Client Secret` en `apps/backend/.env`.

Producción usa el mismo cliente, con la dirección pública agregada a sus
orígenes y URI de redirección (ver [Producción](#producción)).

## Producción

La app publicada ([deployment.md](./deployment.md)) tiene dos servicios en
Render: el sitio estático (`https://course-grid-rde6.onrender.com`) y la API. El
sitio estático reescribe `/api/*` hacia la API, así que para el navegador ambos
son el mismo sitio:

- La cookie `cg_session` es del dominio del **sitio estático**. Sigue siendo
  `SameSite=Lax` y funciona en navegadores que bloquean cookies de terceros.
- `GOOGLE_CALLBACK_URL` apunta al sitio estático:
  `https://course-grid-rde6.onrender.com/api/auth/google/callback`. Google
  regresa ahí, la reescritura lo entrega a la API y la cookie queda en el
  dominio correcto.
- `FRONTEND_URL` es la dirección del sitio estático y `COOKIE_SECURE=true`.
- `JWT_SECRET` lo genera Render y nunca es el de desarrollo.
- La pantalla de consentimiento está publicada («In production»), con la página
  de inicio y el aviso de privacidad (`/privacidad`) que Google exige. No tiene
  logo: subirlo obliga a pasar la verificación de Google.

## Pruebas

```bash
npm test --workspace=backend            # unitarias (servicio, guards, estrategia)
npm run test:e2e --workspace=backend    # e2e con PostgreSQL (JWT sembrados, sin Google)
npm test --workspace=frontend           # componentes (jsdom, fetch mockeado)
```

Los tests **no llaman a Google**: siembran usuarios y firman JWT con
`JWT_SECRET` de pruebas. El flujo real se valida manualmente con
[`quickstart.md`](../specs/002-autenticacion-google/quickstart.md).

## Limitaciones del MVP

- Una sesión activa por usuario (logout invalida todas).
- Sin restricción de dominio: cualquier cuenta de Google puede entrar.
- Si el usuario revoca el acceso desde Google, las sesiones existentes siguen
  válidas hasta expirar; los próximos inicios de sesión fallarán.
- Frontend y API deben estar en el mismo sitio (`SameSite=Lax`). En producción
  lo resuelve la reescritura `/api/*` del sitio estático. Para sitios distintos
  habría que usar `SameSite=None` + `Secure`.
- Los logs nunca incluyen tokens, cookies ni códigos de autorización.

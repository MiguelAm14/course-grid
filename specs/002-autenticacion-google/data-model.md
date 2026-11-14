# Data Model: Autenticación con Google OAuth

**Feature**: `002-autenticacion-google` | **Date**: 2026-11-14

El esquema ya contiene `User` (con `googleId`, `email`, `name`, `photoUrl`,
`preferredShift`) y las entidades de datos por usuario (`ApprovedSubject`,
`SubjectSelection`, `ProfessorExclusion`, `SavedSchedule`). Esta feature solo
agrega la versión del token para poder revocar sesiones y define el ciclo de vida
del usuario y de la sesión.

## Cambio de esquema

```prisma
model User {
  id             String   @id @default(uuid()) @db.Uuid
  googleId       String   @unique
  email          String   @unique
  name           String
  photoUrl       String?
  preferredShift Shift    @default(ANY)
  /// Versión de la sesión. Se incrementa al cerrar sesión para invalidar los
  /// JWT emitidos con una versión anterior.
  tokenVersion   Int      @default(0)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  // ...relaciones sin cambios
}
```

Migración: `apps/backend/prisma/migrations/<timestamp>_add_user_token_version/migration.sql`

```sql
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
```

No hay cambios en otras tablas. El campo **no** se expone en la API.

## Entidades

### `User` (persistida)

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | `uuid` | Clave primaria; identidad interna usada en el claim `sub`. |
| `googleId` | `string` único | Identidad estable de Google (fruto de `profile.id`). |
| `email` | `string` único | Correo verificado por Google; si cambia y colisiona, se rechaza el login. |
| `name` | `string` | Nombre visible (`profile.displayName`). |
| `photoUrl` | `string \| null` | Foto de Google (`profile.photos[0].value`). |
| `preferredShift` | `MORNING \| AFTERNOON \| ANY` | Preferencia por defecto `ANY`; se usará en US-04. |
| `tokenVersion` | `int` | `0` al crear; se incrementa en cada logout. |
| `createdAt` / `updatedAt` | `timestamptz` | Auditoría estándar de Prisma. |

### `AuthSession` (derivada, no persistida)

| Campo | Valor |
| --- | --- |
| Transporte | Cookie `cg_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` en producción) |
| Formato | JWT firmado con HS256 y `JWT_SECRET` |
| Claims | `sub` = `User.id`; `ver` = `User.tokenVersion`; `iat`; `exp` (`JWT_EXPIRES_IN`, 7 d) |
| Duración | 7 días por defecto, configurable |
| Revocación | `ver !== User.tokenVersion` → token inválido |
| Almacenamiento | Ninguno en servidor; la validez se calcula con `exp` + `tokenVersion` |

### `GoogleProfile` (entrada del proveedor)

| Campo | Origen | Regla |
| --- | --- | --- |
| `googleId` | `profile.id` | Obligatorio y no vacío. |
| `email` | `profile.emails[0].value` | Obligatorio; se normaliza a minúsculas para comparar. |
| `name` | `profile.displayName` | Obligatorio; fallback al correo si Google no lo envía. |
| `photoUrl` | `profile.photos[0].value` | Opcional; `null` si no existe. |

`googleId`, `email` y `name` se validan **antes** de cualquier escritura. Un
perfil inválido lanza `OAUTH_FAILED` y no crea registros parciales.

## Flujo de alta y login

```text
1. GET /auth/google
   └─ genera state → cookie cg_oauth_state (5 min) → redirect a Google

2. Google → GET /auth/google/callback?code=...&state=...
   ├─ state inválido / ausente → 401 → frontend ?auth=oauth_failed
   ├─ usuario cancela          → passport fail → frontend ?auth=oauth_failed
   └─ perfil válido
        ├─ buscar User por googleId
        │    ├─ existe → actualizar name/photoUrl/email (si no colisiona)
        │    └─ no existe
        │         ├─ email pertenece a otro googleId → EMAIL_CONFLICT (log) → fail
        │         └─ crear User
        ├─ firmar JWT { sub, ver }
        ├─ set-cookie cg_session (7 d)
        └─ redirect a ${FRONTEND_URL}/profile

3. POST /auth/logout
   ├─ si hay token válido → tokenVersion + 1
   ├─ clear-cookie cg_session
   └─ 204
```

## Transiciones de estado

### Usuario

```text
   no existe ──primer login──▶ activo (tokenVersion = 0)
        ▲                          │
        │                          │ logout
        │                          ▼
        └── no se borra ──── activo (tokenVersion = n + 1)
```

- El usuario nunca se elimina en esta feature.
- `email` y `googleId` son inmutables como claves de identidad.
- Un cambio de correo en Google actualiza `email` solo si no pertenece a otro
  usuario; si colisiona, se conserva el registro anterior y el login falla.

### Sesión

```text
   sin cookie ──login──▶ válida (ver == tokenVersion, exp futuro)
                              │
        logout / cambio de    │
        tokenVersion          ▼
                          inválida (401)
```

- La sesión es válida solo si: firma correcta, `exp > now`, el usuario existe y
  `ver === tokenVersion`.
- Logout invalida **todas** las sesiones del usuario (modelo de una sesión activa).
- La expiración no requiere escritura en base: el guard rechaza el token.

## Reglas de validación y errores

| Situación | Resultado | Código/log |
| --- | --- | --- |
| Sin cookie ni `Authorization` | `401` | `UNAUTHENTICATED` |
| Token mal firmado, expirado o `ver` desactualizado | `401` | `SESSION_EXPIRED` / `UNAUTHENTICATED` |
| `sub` no corresponde a un usuario existente | `401` | `USER_NOT_FOUND` (log) |
| `state` ausente o distinto | `401` + redirect de error | `OAUTH_STATE_MISMATCH` |
| Google no configurado | `503` | `AUTH_NOT_CONFIGURED` |
| Perfil sin `id`/`email` | login falla | `OAUTH_FAILED` |
| Correo ya asociado a otro `googleId` | login falla | `EMAIL_CONFLICT` (log) |
| Cierre de sesión sin token | `204` (limpia cookie) | — |
| Ruta de scraper sin sesión | `401` | `UNAUTHENTICATED` |
| Ruta de scraper con usuario no administrador | `403` | `FORBIDDEN` |
| Ruta de scraper con allowlist vacía | `503` | `ADMIN_NOT_CONFIGURED` |

## Contrato público (`AuthUser`)

`AuthUser` es la proyección de `User` que viaja al frontend:

| `AuthUser` | Origen | Nota |
| --- | --- | --- |
| `id` | `User.id` | Necesario para futuras operaciones por usuario. |
| `email` | `User.email` | Visible solo para el dueño de la sesión. |
| `name` | `User.name` | — |
| `photoUrl` | `User.photoUrl` | Puede ser `null`. |
| `preferredShift` | `User.preferredShift` | Enum compartido `Shift`. |

`googleId`, `tokenVersion`, `createdAt` y `updatedAt` **no** se exponen.

## Invariantes

1. Un `googleId` y un `email` pertenecen como máximo a un usuario.
2. El primer login exitoso crea exactamente un usuario; los posteriores reutilizan
   el mismo `id`.
3. `tokenVersion` solo aumenta; nunca se reinicia.
4. Un JWT es válido solo con firma correcta, `exp` futuro, usuario existente y
   `ver === tokenVersion`.
5. Ningún endpoint privado acepta un `userId` proveniente del cliente; siempre se
   usa la identidad del token (`@CurrentUser()`).
6. No se persisten tokens, códigos de autorización, cookies ni secretos de Google.
7. Las credenciales de Google y `JWT_SECRET` nunca se envían al frontend.
8. El catálogo (`/catalog/*`) permanece público; el refresco y el estado del
   scraper exigen sesión de administrador.

## Relación con historias futuras

- US-03–US-06 usarán `@CurrentUser()` para leer/escribir datos por usuario.
- `preferredShift` ya existe y se expone en `AuthUser` para US-04.
- Las relaciones `User → ApprovedSubject/SubjectSelection/SavedSchedule` ya tienen
  `onDelete: Cascade`; no cambian en esta feature.

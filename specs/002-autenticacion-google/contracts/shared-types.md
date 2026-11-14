# Shared Type Contracts

**Feature**: `002-autenticacion-google` | **Date**: 2026-11-14

Tipos que se agregan a `packages/shared/src/auth.ts` y se re-exportan desde
`packages/shared/src/index.ts`. Backend y frontend consumen los mismos contratos
(Principio I de la constitución).

```ts
/** Turno preferido por el alumno. */
export type Shift = 'MORNING' | 'AFTERNOON' | 'ANY';

/** Usuario autenticado expuesto por la API (proyección pública de `User`). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  photoUrl: string | null;
  preferredShift: Shift;
}

/** Respuesta de `GET /api/auth/me`. */
export interface AuthSessionResponse {
  user: AuthUser;
  /** Fecha de expiración del JWT en ISO 8601. */
  expiresAt: string;
}

/** Valores posibles del parámetro `?auth=` al volver del flujo de Google. */
export type AuthRedirectError = 'oauth_failed';
```

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  AuthRedirectError,
  AuthSessionResponse,
  AuthUser,
  Shift,
} from './auth.js';
```

## Notas de contrato

- `AuthUser` **no** incluye `googleId`, `tokenVersion`, `createdAt` ni
  `updatedAt`; son datos internos de persistencia.
- `expiresAt` se deriva del claim `exp` y sirve para que el frontend pueda
  anticipar el cierre de sesión; no se usa para autorizar (eso lo hace el guard).
- El token **no** viaja en el cuerpo de ninguna respuesta: solo en la cookie
  `cg_session` (`HttpOnly`). Por eso no existe un tipo `AuthTokenResponse`.
- `AuthRedirectError` documenta el parámetro de consulta que el backend agrega al
  redirigir al frontend cuando el login falla o el usuario cancela:
  `${FRONTEND_URL}/?auth=oauth_failed`. El frontend lo lee y muestra un mensaje
  genérico; el detalle (por ejemplo `EMAIL_CONFLICT`) queda en los logs.
- Los errores de los endpoints de autenticación usan el cuerpo estándar de Nest
  (`{ statusCode, message, error }`); no se agrega un tipo de error compartido
  porque el frontend solo distingue `401` (sin sesión) del resto.
- Los endpoints de scraper mantienen sus tipos (`ScrapeRunSummary`,
  `ScrapeStatusResponse`); solo cambia el esquema de seguridad (ver
  [openapi.yaml](./openapi.yaml) y [../plan.md](../plan.md)).

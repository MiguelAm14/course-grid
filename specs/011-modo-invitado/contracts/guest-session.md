# Contract: guest sessions

Covers FR-001…FR-009, FR-015, FR-016 and FR-019. Shared types live in
`packages/shared/src/auth.ts`.

## `AuthUser` (changed)

```ts
export interface AuthUser {
  id: string;
  /** null only for a guest. */
  email: string | null;
  /** null only for a guest. */
  name: string | null;
  photoUrl: string | null;
  plan: string | null;
  /** true while the account has no Google identity (spec 011). */
  isGuest: boolean;
}
```

`AuthRedirectError` stays `'oauth_failed'`. A new query value marks a successful
merge:

```ts
/** Values of the `?auth=` query parameter after the Google callback. */
export type AuthRedirectResult = 'oauth_failed' | 'merged';
```

## `POST /api/auth/guest`

Public. No body.

| Situation | Status | Body | Cookie |
| --- | --- | --- | --- |
| Valid session already present (guest or Google) | `200` | `AuthSessionResponse` of that session | unchanged |
| New guest created | `201` | `AuthSessionResponse` (`user.isGuest = true`, `email`/`name` null, `plan` null) | `cg_session`, 15 days |
| Address over the limit (30 per hour) | `429` | `{ message: "Se crearon muchas cuentas de invitado desde esta red. Espera unos minutos o entra con Google." }` | none |

- An invalid or expired cookie counts as no session: a new guest is created.
- The address is `req.ip` with `trust proxy` from `TRUST_PROXY`. It is never
  stored or logged.

## `GET /api/auth/me` (changed)

Same response as today. For a guest whose `lastSeenAt` is more than 1 hour old:

- it sets `lastSeenAt = now()`;
- it re-issues `cg_session` with a new 15-day expiry, and `expiresAt` in the
  body is the new one.

Google sessions are not renewed and `lastSeenAt` is not written for them.

## `DELETE /api/auth/guest`

Requires a session (`JwtAuthGuard`).

| Situation | Status | Effect |
| --- | --- | --- |
| Guest session | `204` | The `User` row and all its data are deleted; `cg_session` is cleared. |
| Google session | `403` `{ message: "Solo una cuenta de invitado se puede borrar así." }` | Nothing. |
| No or invalid session | `401` | Nothing. |

## `POST /api/auth/logout` (unchanged)

Still increments `tokenVersion`. The frontend does not offer it to guests.

## Admin endpoints

`GET /api/scraper/status` and the session path of `POST /api/scraper/refresh`
reject a guest with `403`: its `email` is `null` and never matches
`SCRAPER_ADMIN_EMAILS` (FR-006).

## Configuration (`apps/backend/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `GUEST_SESSION_DAYS` | `15` | Guest session lifetime and the inactivity limit of the cleanup. |
| `GUEST_LIMIT_PER_HOUR` | `30` | Guests one address may create per hour. |
| `TRUST_PROXY` | unset | Express `trust proxy` (number of hops). Set in Render after quickstart §4. |
| `GUEST_DEBUG_IP` | unset | `true` logs the address the limiter saw, masked to its first two octets, to set `TRUST_PROXY`. Off otherwise. |

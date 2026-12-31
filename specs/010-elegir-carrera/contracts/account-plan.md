# Contract: the account's career

FR-011, FR-012, FR-013, FR-013b. Types live in `@course-grid/shared`.

## `AuthUser` (changed)

```ts
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  photoUrl: string | null;
  /** Code of the account's career (`'1'`, `'a'`, `'Z'`…), or null until picked. */
  plan: string | null;
}
```

`GET /api/auth/me` returns it inside `AuthSessionResponse` as before. The
frontend shows «¿Qué carrera estudias?» when `user.plan === null`.

## `PUT /api/account/plan`

Sets or changes the account's career. Guarded by `JwtAuthGuard`; the user comes
only from the session.

**Request** (`AccountPlanRequest`)

```json
{ "plan": "8" }
```

- `plan`: required, a non-empty string of at most 10 characters, trimmed and
  compared case-sensitively.

**Responses**

| Status | Body | When |
| --- | --- | --- |
| 200 | `AccountPlanResponse` `{ "plan": "8" }` | Saved. It is idempotent: the same code again also returns 200. |
| 400 | Nest validation error | Missing, empty or too long. |
| 401 | — | No valid session. |
| 404 | `{ "message": "El plan \"<code>\" no existe." }` | The code is not a known `AcademicPlan`. |

**Effects**

- Only `User.planId` changes. No student data is deleted (FR-016).
- The JWT does not change. The next `GET /auth/me`, and every guarded request,
  sees the new career because the session is resolved from the database.

**Undo (FR-013b)**: the frontend calls the same endpoint with the previous code.
There is no special undo endpoint.

## Errors on student endpoints without a career

Every student-scoped endpoint (see [student-scope.md](./student-scope.md))
answers **409** `{ "message": "Elige tu carrera primero." }` when `user.plan` is
`null`. The frontend never calls them in that state; the 409 is a safety net.

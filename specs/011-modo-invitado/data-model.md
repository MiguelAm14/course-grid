# Data model: Modo invitado

One migration changes `User`. No other table changes.

## `User` (changed)

| Field | Before | After | Notes |
| --- | --- | --- | --- |
| `googleId` | `String @unique` | `String? @unique` | `NULL` only for guests. Postgres allows many `NULL`s in a unique index. |
| `email` | `String @unique` | `String? @unique` | `NULL` only for guests. |
| `name` | `String` | `String?` | `NULL` only for guests. |
| `isGuest` | — | `Boolean @default(false)` | `true` from `POST /auth/guest` until conversion. |
| `lastSeenAt` | — | `DateTime @default(now())` | Last use. Updated by `GET /auth/me` at most once per hour (guests only). |

New index: `@@index([isGuest, lastSeenAt])`, for the cleanup query.

### Constraint (manual SQL in the migration)

```sql
ALTER TABLE "User" ADD CONSTRAINT "User_identity_check"
  CHECK ("isGuest" OR ("googleId" IS NOT NULL AND "email" IS NOT NULL AND "name" IS NOT NULL));
```

Prisma cannot express `CHECK` constraints. The constitution (Principle IV)
allows manual SQL for them, and the migration says why.

### Existing rows

Every existing user is a Google user. `isGuest` defaults to `false`, and
`lastSeenAt` defaults to the migration time. No backfill is needed.

## State transitions

```text
                     POST /auth/guest
   (no account) ───────────────────────▶ Guest (isGuest, no googleId/email/name)
                                            │
        ┌───────────────────────────────────┼───────────────────────────────────┐
        │ Google, new account               │ Google, existing account          │ DELETE /auth/guest
        ▼                                   ▼                                   │ or 15 days unused
  Google user (same id;              merge into existing user,                  ▼
  googleId/email/name set,           guest row deleted                      deleted
  isGuest = false)                   (?auth=merged)                         (cascade)
```

- A Google user never becomes a guest (out of scope).
- The cleanup only matches `isGuest = true`, so a converted account is never
  deleted by it (FR-018).

## Student data (unchanged tables)

Approved subjects, selections, exclusions and saved schedules keep their
`userId` foreign key with `onDelete: Cascade`, so deleting a guest deletes its
data. The merge rules are in [research.md R6](./research.md#r6--merge-rules):

- **Set unions** (`skipDuplicates`): approved subjects, selections, exclusions.
- **Move**: saved schedules.
- **Fallback**: the career and the hour range of the existing account win; the
  guest's are used only where the account has none.

## What is never stored

- No name, email or photo for a guest (FR-020).
- No network address: the creation limit lives in memory and forgets each entry
  after an hour (research R4).

## Size (SC-006)

A guest with a career, 20 approved subjects, 6 selections and 3 saved
schedules is about 5 KB with indexes. Even 1,000 guests alive at once stay
under 5 MB, about 1 % of the free plan's 0.5 GB.

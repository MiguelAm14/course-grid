# Contract: guest cleanup

Covers FR-017…FR-019. See [research R8](../research.md).

## `GuestCleanupService.deleteInactive(now = new Date())`

```sql
DELETE FROM "User" WHERE "isGuest" = true AND "lastSeenAt" < now - GUEST_SESSION_DAYS
```

This is a Prisma `deleteMany`. The cascade removes the student rows. It returns
the number of users deleted and logs it (no ids).

## `POST /api/guests/cleanup`

Guarded by `ScraperAccessGuard`: the `X-Refresh-Key` header, or an admin
session.

| Situation | Status | Body |
| --- | --- | --- |
| Authorized | `200` | `{ deleted: number }` (`GuestCleanupResponse` in shared) |
| No key and no admin session | `401` / `403` | as the refresh endpoint |

## Triggers

- **Production**: `refresh-catalog.yml` gets a step «Delete inactive guests»
  between «Wake the server» and «Refresh every career». It posts with the same
  key file and adds one line to the summary («Invitados borrados: N»). A failure
  of this step does not stop the refresh.
- **Local**: `@Cron(CronExpression.EVERY_DAY_AT_4AM)` in `GuestCleanupService`.
  It always runs; the query is idempotent and cheap.

## Guarantees

- Only `isGuest = true` rows are ever deleted (FR-018).
- A guest used within the window is untouched, because every app load moves
  `lastSeenAt` forward, at most one hour behind.
- A missed day is caught by the next run, so a guest lives at most
  15 days + 1 day + 1 hour after its last use (SC-003: under 16 days when the
  workflow runs daily).

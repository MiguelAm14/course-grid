# Contract: Google sign-in from a guest session

Covers FR-010…FR-014. See [research R5 and R6](../research.md).

## Flow

```text
Guest tab ── GET /api/auth/google ──▶ Google ──▶ GET /api/auth/google/callback
                                                   (cg_session of the guest comes along: SameSite=Lax, top-level GET)
```

`GoogleStrategy` uses `passReqToCallback: true`. It resolves the request's
session. If that session belongs to a guest (`isGuest`), it calls
`AuthService.signInWithGoogle(profile, guestId)`; otherwise it calls it with
`guestId = null`, which does the same as today.

## `signInWithGoogle(profile, guestId)`

Everything runs in one Prisma interactive transaction:

| Case | Writes | Redirect |
| --- | --- | --- |
| No guest, account exists | update `email`, `name`, `photoUrl` (today) | `/` |
| No guest, new account | create user (today) | `/` |
| Guest, **new** Google account | `UPDATE` the guest row: `googleId`, `email`, `name`, `photoUrl`, `isGuest = false` | `/` |
| Guest, **existing** Google account | merge the guest into the account (below), delete the guest | `/?auth=merged` |
| Email owned by another Google identity | nothing (`EmailConflictError`) | `/?auth=oauth_failed` |
| Any error | rolled back | `/?auth=oauth_failed`, and the guest cookie is kept |

### Merge (guest `G` into account `A`)

1. `approvedSubject.createMany({ data: G's rows with userId A, skipDuplicates: true })`
2. `subjectSelection.createMany({ … skipDuplicates: true })`
3. `professorExclusion.createMany({ … skipDuplicates: true })`
4. `savedSchedule.updateMany({ where: { userId: G }, data: { userId: A } })`
5. `user.update(A)`: `planId: A.planId ?? G.planId`. If A has neither
   `earliestStartMin` nor `latestEndMin`, it takes G's pair.
6. `user.delete(G)`. The cascade drops G's leftover duplicate rows.

### Session after the callback

The callback issues a normal Google session (`JWT_EXPIRES_IN`) for the
resulting user and replaces `cg_session`. After a merge, the guest's old token
stops working because its user no longer exists.

## Tests (e2e)

- Guest with data → a new Google account: same user id, `isGuest = false`, all
  rows intact.
- Guest with data in two careers → an existing account with overlapping data:
  union without duplicates, every schedule of both, the account's career and
  range kept, guest deleted, redirect `?auth=merged`.
- Existing account without career or range → takes the guest's.
- Forced failure inside the transaction → nothing changed and the guest is
  still valid.

# Contract: saved schedules (overlap marking)

`SavedScheduleResponse` in `packages/shared/src/saved-schedules.ts` gains:

```ts
overlaps: ScheduleOverlap[]; // same type as in generation; [] when none (FR-023)
```

The server computes it on every read from the saved groups (R7):

- `GET /api/saved-schedules`;
- the response of `POST /api/saved-schedules`;
- the response of `PATCH /api/saved-schedules/:id`.

Saving needs no change. A combination with overlaps is saved like any other.
There is no schema change.

# Contract: hour range preference

Types live in `packages/shared/src/preferences.ts`.

```ts
export interface HourRange {
  desde: string | null; // «entro después de», 'HH:MM' on a half hour; null = no limit
  hasta: string | null; // «salgo antes de», 'HH:MM' on a half hour; null = no limit
}

export interface PreferencesResponse {
  selectedSubjects: SelectedSubject[];
  exclusions: SubjectExclusions[];
  hours: HourRange; // new
  shift: Shift; // derived; removed in the UI phase (R8)
}

/** Body and response of `PUT /api/preferences/hours`. */
export type HourRangePayload = HourRange;
```

## PUT /api/preferences/hours (new)

- Body: `HourRange`. `{ desde: null, hasta: null }` clears the range.
- `200`: the stored range.
- `400`: not `HH:MM`, not on a half hour, outside 00:00–24:00, or `desde >= hasta`
  when both are set (FR-005). The message is in Spanish and says why.

## PUT /api/preferences/shift (kept until the UI phase)

The contract is unchanged. It writes the range:

- `MORNING` gives `{ desde: null, hasta: '15:00' }`.
- `AFTERNOON` gives `{ desde: '12:00', hasta: null }`.
- `ANY` gives `{ desde: null, hasta: null }`.

It returns `{ shift }`. `shift` in `GET /api/preferences` and in the session user is
derived as R8 describes. The UI PR deletes this endpoint, the derived fields and
the `Shift` type.

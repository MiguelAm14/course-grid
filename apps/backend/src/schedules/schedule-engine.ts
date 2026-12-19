import type { ScheduleSort } from '@course-grid/shared';

/** Hour range in minutes since midnight; `null` means no limit. */
export interface HourRangeMinutes {
  startMin: number | null;
  endMin: number | null;
}

const DAY_MINUTES = 1440;
const WEEKDAY_INDEX: Record<string, number> = {
  MONDAY: 0,
  TUESDAY: 1,
  WEDNESDAY: 2,
  THURSDAY: 3,
  FRIDAY: 4,
  SATURDAY: 5,
  SUNDAY: 6,
};

/** A scheduled block used by the engine. */
export interface EngineSession {
  weekday: string;
  startMin: number;
  endMin: number;
  classroom: string;
}

/** A section candidate for a subject. */
export interface EngineOffering {
  id: string;
  subjectId: string;
  clave: string;
  materia: string;
  seccion: string;
  professorId: string;
  profesor: string;
  sessions: EngineSession[];
}

/** A selected subject with its eligible sections. */
export interface EngineSubject {
  subjectId: string;
  clave: string;
  offerings: EngineOffering[];
}

/** Returns `true` when two sessions share a day and intersect. */
export function overlaps(a: EngineSession, b: EngineSession): boolean {
  return (
    a.weekday === b.weekday && a.startMin < b.endMin && b.startMin < a.endMin
  );
}

/** Returns `true` when the candidate conflicts with any chosen section. */
export function hasConflict(
  chosen: EngineOffering[],
  candidate: EngineOffering,
): boolean {
  return chosen.some((existing) =>
    existing.sessions.some((left) =>
      candidate.sessions.some((right) => overlaps(left, right)),
    ),
  );
}

/** A time span the student wants free on the given weekdays. */
export interface BlockedTimeMinutes {
  startMin: number;
  endMin: number;
  /** Persisted weekday names such as `MONDAY`. */
  weekdays: string[];
}

/** Options that narrow the search itself. */
export interface SearchOptions {
  /** Weekly free minutes allowed; `null` or missing means no limit. */
  maxFreeMinutes?: number | null;
  /**
   * Subjects whose long sessions accept a complete class in their extra hour.
   * Missing or empty keeps the rule of always: no overlap at all.
   */
  overlapSubjectIds?: ReadonlySet<string>;
}

/**
 * Keeps the sections whose sessions all start at or after `startMin` and end at
 * or before `endMin`. A `null` limit applies no filter.
 */
export function applyHourRange(
  offerings: EngineOffering[],
  range: HourRangeMinutes,
): EngineOffering[] {
  return offerings.filter((offering) =>
    offering.sessions.every(
      (session) =>
        (range.startMin === null || session.startMin >= range.startMin) &&
        (range.endMin === null || session.endMin <= range.endMin),
    ),
  );
}

/**
 * Removes the sections with a class that intersects a blocked time on one of
 * its weekdays. Spans that only touch at an end do not intersect.
 */
export function applyBlockedTimes(
  offerings: EngineOffering[],
  blockedTimes: BlockedTimeMinutes[],
): EngineOffering[] {
  if (blockedTimes.length === 0) {
    return [...offerings];
  }

  return offerings.filter(
    (offering) =>
      !offering.sessions.some((session) =>
        blockedTimes.some(
          (blocked) =>
            blocked.weekdays.includes(session.weekday) &&
            session.startMin < blocked.endMin &&
            blocked.startMin < session.endMin,
        ),
      ),
  );
}

/** Removes the sections of excluded professors. */
export function applyExclusions(
  offerings: EngineOffering[],
  excludedProfessorIds: ReadonlySet<string>,
): EngineOffering[] {
  return offerings.filter(
    (offering) => !excludedProfessorIds.has(offering.professorId),
  );
}

function compareOfferings(a: EngineOffering, b: EngineOffering): number {
  return (
    a.seccion.localeCompare(b.seccion) ||
    a.profesor.localeCompare(b.profesor) ||
    a.id.localeCompare(b.id)
  );
}

/** Minutes of a session that must stay free of overlap to count as a class. */
export const MIN_REMAINING_MINUTES = 60;

/** Time a marked subject loses because another class takes part of a session. */
export interface EngineOverlap {
  /** The subject that loses time. */
  subjectId: string;
  materia: string;
  /** The subject whose class is taken complete. */
  otherSubjectId: string;
  weekday: string;
  startMin: number;
  endMin: number;
  minutes: number;
}

interface SessionRef {
  offering: EngineOffering;
  session: EngineSession;
}

function duration(session: EngineSession): number {
  return session.endMin - session.startMin;
}

function overlapMinutes(a: EngineSession, b: EngineSession): number {
  return Math.min(a.endMin, b.endMin) - Math.max(a.startMin, b.startMin);
}

function isMarked(
  offering: EngineOffering,
  marked: ReadonlySet<string> | null,
): boolean {
  return marked === null || marked.has(offering.subjectId);
}

/**
 * `true` when this session could take `minutes` of overlap on its own: its
 * subject is marked, it lasts more than an hour and an hour stays free.
 */
function canAbsorb(
  offering: EngineOffering,
  session: EngineSession,
  minutes: number,
  marked: ReadonlySet<string> | null,
): boolean {
  return (
    isMarked(offering, marked) &&
    duration(session) > MIN_REMAINING_MINUTES &&
    duration(session) - minutes >= MIN_REMAINING_MINUTES
  );
}

/**
 * Checks and describes the overlaps of a whole combination.
 *
 * An overlap is allowed when one side, the absorber, belongs to a marked
 * subject and keeps at least an hour of that session free, and the other side
 * is a complete class: it takes part in no other overlap. When both sides
 * could absorb, the one that keeps more free time does, and on a tie the one
 * with the smaller clave, so the time is charged to a single subject.
 *
 * `marked` is `null` for a saved schedule, where the marks are unknown and
 * every subject counts as marked.
 */
export function resolveOverlaps(
  combination: EngineOffering[],
  marked: ReadonlySet<string> | null,
): { valid: boolean; overlaps: EngineOverlap[] } {
  const refs: SessionRef[] = [];

  for (const offering of combination) {
    for (const session of offering.sessions) {
      refs.push({ offering, session });
    }
  }

  const pairs: Array<{ a: SessionRef; b: SessionRef; minutes: number }> = [];
  const pairsPerOffering = new Map<string, number>();

  for (let i = 0; i < refs.length; i += 1) {
    for (let j = i + 1; j < refs.length; j += 1) {
      const a = refs[i];
      const b = refs[j];

      if (a.offering.id !== b.offering.id && overlaps(a.session, b.session)) {
        pairs.push({ a, b, minutes: overlapMinutes(a.session, b.session) });
        for (const id of [a.offering.id, b.offering.id]) {
          pairsPerOffering.set(id, (pairsPerOffering.get(id) ?? 0) + 1);
        }
      }
    }
  }

  if (pairs.length === 0) {
    return { valid: true, overlaps: [] };
  }

  let valid = true;
  const lost = new Map<EngineSession, number>();
  const overlapsFound: EngineOverlap[] = [];

  for (const { a, b, minutes } of pairs) {
    const aComplete = pairsPerOffering.get(a.offering.id) === 1;
    const bComplete = pairsPerOffering.get(b.offering.id) === 1;
    let absorber: SessionRef;
    let complete: SessionRef;

    if (aComplete && bComplete) {
      const aCan = canAbsorb(a.offering, a.session, minutes, marked);
      const bCan = canAbsorb(b.offering, b.session, minutes, marked);
      const aSlack = duration(a.session) - minutes;
      const bSlack = duration(b.session) - minutes;
      const aFirst =
        aCan !== bCan
          ? aCan
          : aSlack !== bSlack
            ? aSlack > bSlack
            : a.offering.clave.localeCompare(b.offering.clave) <= 0;

      [absorber, complete] = aFirst ? [a, b] : [b, a];
    } else if (aComplete || bComplete) {
      [absorber, complete] = aComplete ? [b, a] : [a, b];
    } else {
      valid = false;
      [absorber, complete] = [a, b];
    }

    lost.set(absorber.session, (lost.get(absorber.session) ?? 0) + minutes);
    overlapsFound.push({
      subjectId: absorber.offering.subjectId,
      materia: absorber.offering.materia,
      otherSubjectId: complete.offering.subjectId,
      weekday: absorber.session.weekday,
      startMin: Math.max(a.session.startMin, b.session.startMin),
      endMin: Math.min(a.session.endMin, b.session.endMin),
      minutes,
    });

    if (
      !isMarked(absorber.offering, marked) ||
      duration(absorber.session) <= MIN_REMAINING_MINUTES
    ) {
      valid = false;
    }
  }

  for (const ref of refs) {
    const total = lost.get(ref.session);

    if (
      total !== undefined &&
      duration(ref.session) - total < MIN_REMAINING_MINUTES
    ) {
      valid = false;
    }
  }

  overlapsFound.sort(
    (x, y) =>
      weekdayRank(x.weekday) - weekdayRank(y.weekday) ||
      x.startMin - y.startMin ||
      x.subjectId.localeCompare(y.subjectId),
  );

  return { valid, overlaps: overlapsFound };
}

function weekdayRank(weekday: string): number {
  return WEEKDAY_INDEX[weekday] ?? 0;
}

/**
 * Counts the overlapping pairs a candidate adds to the chosen sections, or
 * `-1` when one of them could never be allowed. Without marked subjects any
 * overlap is a conflict, exactly as before.
 */
function overlapsAdded(
  chosen: EngineOffering[],
  candidate: EngineOffering,
  marked: ReadonlySet<string> | undefined,
): number {
  if (marked === undefined || marked.size === 0) {
    return hasConflict(chosen, candidate) ? -1 : 0;
  }

  let added = 0;

  for (const existing of chosen) {
    for (const left of existing.sessions) {
      for (const right of candidate.sessions) {
        if (!overlaps(left, right)) {
          continue;
        }

        const minutes = overlapMinutes(left, right);

        if (
          !canAbsorb(existing, left, minutes, marked) &&
          !canAbsorb(candidate, right, minutes, marked)
        ) {
          return -1;
        }

        added += 1;
      }
    }
  }

  return added;
}

function orderSubjects(subjects: EngineSubject[]): EngineSubject[] {
  return [...subjects]
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .map((subject) => ({
      ...subject,
      offerings: [...subject.offerings].sort(compareOfferings),
    }));
}

/**
 * Walks every non-overlapping combination with exactly one section per
 * subject, in a deterministic order, and calls `onLeaf` with each one. The
 * array passed to `onLeaf` is reused: copy it to keep it.
 */
function searchCombinations(
  subjects: EngineSubject[],
  options: SearchOptions,
  onLeaf: (chosen: EngineOffering[]) => void,
): void {
  const ordered = orderSubjects(subjects);
  const maxFree = options.maxFreeMinutes ?? null;
  const marked = options.overlapSubjectIds;

  function walk(
    index: number,
    chosen: EngineOffering[],
    overlapCount: number,
  ): void {
    if (index === ordered.length) {
      if (
        (overlapCount === 0 ||
          resolveOverlaps(chosen, marked ?? new Set()).valid) &&
        (maxFree === null || weeklyFreeMinutes(chosen) <= maxFree)
      ) {
        onLeaf(chosen);
      }
      return;
    }

    for (const offering of ordered[index].offerings) {
      const added = overlapsAdded(chosen, offering, marked);

      if (added >= 0) {
        chosen.push(offering);
        walk(index + 1, chosen, overlapCount + added);
        chosen.pop();
      }
    }
  }

  walk(0, [], 0);
}

/**
 * Generates every non-overlapping combination with exactly one section per
 * subject. Subjects and sections are ordered deterministically.
 */
export function generateCombinations(
  subjects: EngineSubject[],
  options: SearchOptions = {},
): EngineOffering[][] {
  const combinations: EngineOffering[][] = [];

  searchCombinations(subjects, options, (chosen) =>
    combinations.push([...chosen]),
  );

  return combinations;
}

/** Counts the combinations without building them. */
export function countCombinations(
  subjects: EngineSubject[],
  options: SearchOptions = {},
): number {
  let count = 0;

  searchCombinations(subjects, options, () => {
    count += 1;
  });

  return count;
}

/** Earliest start and latest end of the week for a combination. */
export function weekBounds(combination: EngineOffering[]): {
  firstStart: number;
  lastEnd: number;
} {
  let firstStart = Infinity;
  let lastEnd = -Infinity;

  for (const offering of combination) {
    for (const session of offering.sessions) {
      firstStart = Math.min(firstStart, session.startMin);
      lastEnd = Math.max(lastEnd, session.endMin);
    }
  }

  return { firstStart, lastEnd };
}

/** Bits that hold the end of an interval in an encoded week offset. */
const END_BITS = 14;
const END_MASK = (1 << END_BITS) - 1;
let intervalBuffer = new Int32Array(128);

/**
 * Weekly free minutes: for each day, the sum of the gaps between the merged
 * class intervals.
 *
 * It runs on every combination of a search, so it avoids allocating: each
 * interval becomes one integer `(start << 14) | end`, with both measured from
 * Monday 00:00, in a reusable buffer that a numeric sort orders by start.
 */
export function weeklyFreeMinutes(combination: EngineOffering[]): number {
  let size = 0;

  for (const offering of combination) {
    size += offering.sessions.length;
  }

  if (size > intervalBuffer.length) {
    intervalBuffer = new Int32Array(size * 2);
  }

  let count = 0;

  for (const offering of combination) {
    for (const session of offering.sessions) {
      const offset = (WEEKDAY_INDEX[session.weekday] ?? 0) * DAY_MINUTES;
      intervalBuffer[count] =
        ((offset + session.startMin) << END_BITS) | (offset + session.endMin);
      count += 1;
    }
  }

  const intervals = intervalBuffer.subarray(0, count).sort();

  let free = 0;
  let currentEnd = intervals[0] & END_MASK;

  for (let index = 1; index < count; index += 1) {
    const start = intervals[index] >> END_BITS;
    const end = intervals[index] & END_MASK;

    // A gap only counts inside a day: the end of the previous class and the
    // start of the next one must fall on the same day.
    if (
      start > currentEnd &&
      Math.floor((currentEnd - 1) / DAY_MINUTES) ===
        Math.floor(start / DAY_MINUTES)
    ) {
      free += start - currentEnd;
    }

    if (end > currentEnd) {
      currentEnd = end;
    }
  }

  return free;
}

/**
 * Orders combinations by the chosen criterion with a stable sort, so ties keep
 * the input order. Without a criterion the list is returned in the same order.
 */
export function sortCombinations(
  combinations: EngineOffering[][],
  sort: ScheduleSort | null,
): EngineOffering[][] {
  if (sort === null) {
    return combinations;
  }

  const keyed = combinations.map((combination) => {
    switch (sort) {
      case 'EARLIEST_EXIT':
        return { combination, key: weekBounds(combination).lastEnd };
      case 'LATEST_ENTRY':
        return { combination, key: -weekBounds(combination).firstStart };
      case 'LEAST_FREE':
        return { combination, key: weeklyFreeMinutes(combination) };
    }
  });

  return keyed.sort((a, b) => a.key - b.key).map((entry) => entry.combination);
}

import type { ScheduleSort } from '@course-grid/shared';

/** Hour range in minutes since midnight; `null` means no limit. */
export interface HourRangeMinutes {
  startMin: number | null;
  endMin: number | null;
}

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

  function walk(index: number, chosen: EngineOffering[]): void {
    if (index === ordered.length) {
      if (maxFree === null || weeklyFreeMinutes(chosen) <= maxFree) {
        onLeaf(chosen);
      }
      return;
    }

    for (const offering of ordered[index].offerings) {
      if (!hasConflict(chosen, offering)) {
        chosen.push(offering);
        walk(index + 1, chosen);
        chosen.pop();
      }
    }
  }

  walk(0, []);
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

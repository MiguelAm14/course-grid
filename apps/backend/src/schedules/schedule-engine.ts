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
  onLeaf: (chosen: EngineOffering[]) => void,
): void {
  const ordered = orderSubjects(subjects);

  function walk(index: number, chosen: EngineOffering[]): void {
    if (index === ordered.length) {
      onLeaf(chosen);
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
): EngineOffering[][] {
  const combinations: EngineOffering[][] = [];

  searchCombinations(subjects, (chosen) => combinations.push([...chosen]));

  return combinations;
}

/** Counts the combinations without building them. */
export function countCombinations(subjects: EngineSubject[]): number {
  let count = 0;

  searchCombinations(subjects, () => {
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

/**
 * Weekly free minutes: for each day, the sum of the gaps between the merged
 * class intervals.
 */
export function weeklyFreeMinutes(combination: EngineOffering[]): number {
  const byDay = new Map<string, Array<[number, number]>>();

  for (const offering of combination) {
    for (const session of offering.sessions) {
      const intervals = byDay.get(session.weekday) ?? [];
      intervals.push([session.startMin, session.endMin]);
      byDay.set(session.weekday, intervals);
    }
  }

  let free = 0;

  for (const intervals of byDay.values()) {
    intervals.sort((a, b) => a[0] - b[0]);
    let currentEnd = intervals[0][1];

    for (const [start, end] of intervals.slice(1)) {
      if (start > currentEnd) {
        free += start - currentEnd;
      }
      currentEnd = Math.max(currentEnd, end);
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

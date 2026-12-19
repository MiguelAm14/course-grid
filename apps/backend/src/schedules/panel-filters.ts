import type { BlockingFilter } from '@course-grid/shared';
import {
  applyBlockedTimes,
  applyHourRange,
  countCombinations,
} from './schedule-engine.js';
import type {
  BlockedTimeMinutes,
  EngineSubject,
  HourRangeMinutes,
} from './schedule-engine.js';

/** Every filter that narrows the options without changing the selection. */
export interface PanelFilters {
  range: HourRangeMinutes;
  maxFreeMinutes: number | null;
  blockedTimes: BlockedTimeMinutes[];
  /** Subject id to the only groups of that subject that may be used. */
  pinned: Map<string, Set<string>>;
  /**
   * Subjects that accept overlap in the extra hour. It is the student's
   * decision, not a filter: it widens the options and is never blamed.
   */
  overlapSubjectIds: ReadonlySet<string>;
}

/** The subjects that survive the filters and the ones left without groups. */
export interface FilteredSubjects {
  subjects: EngineSubject[];
  /** Claves of the subjects with no group left. */
  emptyClaves: string[];
}

/** `true` when at least one filter narrows the options. */
export function hasPanelFilters(filters: PanelFilters): boolean {
  return (
    filters.range.startMin !== null ||
    filters.range.endMin !== null ||
    filters.maxFreeMinutes !== null ||
    filters.blockedTimes.length > 0 ||
    filters.pinned.size > 0
  );
}

/** Applies pinned groups, the hour range and the blocked times per subject. */
export function filterSubjects(
  base: EngineSubject[],
  filters: PanelFilters,
): FilteredSubjects {
  const subjects: EngineSubject[] = [];
  const emptyClaves: string[] = [];

  for (const subject of base) {
    const pins = filters.pinned.get(subject.subjectId);
    const pinned =
      pins === undefined
        ? subject.offerings
        : subject.offerings.filter((offering) => pins.has(offering.id));
    const offerings = applyBlockedTimes(
      applyHourRange(pinned, filters.range),
      filters.blockedTimes,
    );

    if (offerings.length === 0) {
      emptyClaves.push(subject.clave);
    } else {
      subjects.push({ ...subject, offerings });
    }
  }

  return { subjects, emptyClaves };
}

/** Counts the combinations that survive every filter. */
export function countWithFilters(
  base: EngineSubject[],
  filters: PanelFilters,
): number {
  const { subjects, emptyClaves } = filterSubjects(base, filters);

  return emptyClaves.length > 0
    ? 0
    : countCombinations(subjects, {
        maxFreeMinutes: filters.maxFreeMinutes,
        overlapSubjectIds: filters.overlapSubjectIds,
      });
}

/**
 * Names each active filter whose removal alone would bring options back, with
 * how many there would be. Meant for the case where the filters leave none.
 */
export function findBlockingFilters(
  base: EngineSubject[],
  filters: PanelFilters,
): BlockingFilter[] {
  const blocking: BlockingFilter[] = [];

  function consider(
    kind: BlockingFilter['kind'],
    relaxed: PanelFilters,
    index: number | null = null,
    offeringId: string | null = null,
  ): void {
    const totalWithout = countWithFilters(base, relaxed);

    if (totalWithout > 0) {
      blocking.push({ kind, index, offeringId, totalWithout });
    }
  }

  if (filters.range.startMin !== null) {
    consider('HOURS_FROM', {
      ...filters,
      range: { ...filters.range, startMin: null },
    });
  }

  if (filters.range.endMin !== null) {
    consider('HOURS_TO', {
      ...filters,
      range: { ...filters.range, endMin: null },
    });
  }

  if (filters.maxFreeMinutes !== null) {
    consider('MAX_FREE', { ...filters, maxFreeMinutes: null });
  }

  filters.blockedTimes.forEach((_, position) => {
    consider(
      'BLOCKED_TIME',
      {
        ...filters,
        blockedTimes: filters.blockedTimes.filter(
          (_, other) => other !== position,
        ),
      },
      position,
    );
  });

  for (const [subjectId, ids] of filters.pinned) {
    for (const offeringId of ids) {
      const remaining = new Set(ids);
      remaining.delete(offeringId);
      const pinned = new Map(filters.pinned);

      if (remaining.size === 0) {
        pinned.delete(subjectId);
      } else {
        pinned.set(subjectId, remaining);
      }

      consider('PINNED', { ...filters, pinned }, null, offeringId);
    }
  }

  return blocking;
}

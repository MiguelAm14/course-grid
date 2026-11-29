import type { Shift } from '@course-grid/shared';

/** Noon cutoff used to classify a session as morning or afternoon. */
export const SHIFT_CUTOFF_MINUTES = 720;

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

/** Keeps the sections that respect the global shift preference. */
export function applyShift(
  offerings: EngineOffering[],
  shift: Shift,
): EngineOffering[] {
  if (shift === 'ANY') {
    return [...offerings];
  }

  return offerings.filter((offering) =>
    offering.sessions.every((session) =>
      shift === 'MORNING'
        ? session.startMin < SHIFT_CUTOFF_MINUTES
        : session.startMin >= SHIFT_CUTOFF_MINUTES,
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

/**
 * Generates every non-overlapping combination with exactly one section per
 * subject. Subjects and sections are ordered deterministically.
 */
export function generateCombinations(
  subjects: EngineSubject[],
): EngineOffering[][] {
  const ordered = [...subjects]
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .map((subject) => ({
      ...subject,
      offerings: [...subject.offerings].sort(compareOfferings),
    }));

  const combinations: EngineOffering[][] = [];

  function walk(index: number, chosen: EngineOffering[]): void {
    if (index === ordered.length) {
      combinations.push([...chosen]);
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
  return combinations;
}

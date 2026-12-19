import type { ScheduleOverlap } from '@course-grid/shared';
import { formatMinutes, WEEKDAY_LABELS } from '../common/time.js';
import { resolveOverlaps } from './schedule-engine.js';
import type { EngineOffering } from './schedule-engine.js';

/**
 * Describes, with API labels, the time that marked subjects lose in a
 * combination. It is empty when the combination uses no overlap. Pass `null`
 * for a saved schedule, where the marked subjects are unknown.
 */
export function describeOverlaps(
  combination: EngineOffering[],
  marked: ReadonlySet<string> | null,
): ScheduleOverlap[] {
  return resolveOverlaps(combination, marked).overlaps.map((overlap) => ({
    subjectId: overlap.subjectId,
    materia: overlap.materia,
    otherSubjectId: overlap.otherSubjectId,
    dia: WEEKDAY_LABELS[overlap.weekday],
    horaInicio: formatMinutes(overlap.startMin),
    horaFin: formatMinutes(overlap.endMin),
    minutos: overlap.minutes,
  }));
}

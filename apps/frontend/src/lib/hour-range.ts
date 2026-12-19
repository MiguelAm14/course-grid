import type { HourRange } from '@course-grid/shared';

/** Half hours offered by the hour selectors, as the API spells them. */
export const HALF_HOURS: string[] = Array.from({ length: 31 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');

  return `${hours}:${minutes % 60 === 0 ? '00' : '30'}`;
});

export interface HourRangePreset {
  id: 'morning' | 'afternoon' | 'any';
  label: string;
  range: HourRange;
}

/**
 * Shortcuts that only fill the selectors. Mañana and Tarde are the defaults the
 * product owner set when the range replaced the shift.
 */
export const HOUR_RANGE_PRESETS: HourRangePreset[] = [
  { id: 'morning', label: 'Mañana', range: { desde: null, hasta: '15:00' } },
  { id: 'afternoon', label: 'Tarde', range: { desde: '12:00', hasta: null } },
  { id: 'any', label: 'Todo el día', range: { desde: null, hasta: null } },
];

/** `07:30` → `7:30`. */
export function formatHour(value: string): string {
  return value.replace(/^0/, '');
}

export function sameRange(a: HourRange, b: HourRange): boolean {
  return a.desde === b.desde && a.hasta === b.hasta;
}

/** Whether the entry comes before the exit; an open side always fits. */
export function isOrderedRange(range: HourRange): boolean {
  return range.desde === null || range.hasta === null || range.desde < range.hasta;
}

/** Phrase for the Inicio summary: «saliendo antes de las 15:00». */
export function rangePhrase(range: HourRange): string {
  if (range.desde !== null && range.hasta !== null) {
    return `de ${formatHour(range.desde)} a ${formatHour(range.hasta)}`;
  }

  if (range.hasta !== null) {
    return `saliendo antes de las ${formatHour(range.hasta)}`;
  }

  if (range.desde !== null) {
    return `entrando después de las ${formatHour(range.desde)}`;
  }

  return 'a cualquier hora';
}

import type { DiaSemana } from '@course-grid/shared';

/** Labels used by the API for the persisted weekday enum. */
export const WEEKDAY_LABELS: Record<string, DiaSemana> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
};

/** Persisted weekday enum value for each API day label. */
export const WEEKDAY_BY_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(WEEKDAY_LABELS).map(([weekday, label]) => [label, weekday]),
);

/** Sort order for the persisted weekday enum. */
export const WEEKDAY_ORDER: Record<string, number> = {
  MONDAY: 0,
  TUESDAY: 1,
  WEDNESDAY: 2,
  THURSDAY: 3,
  FRIDAY: 4,
};

/** Formats minutes from midnight as `HH:MM`. */
export function formatMinutes(value: number): string {
  const hours = Math.floor(value / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (value % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Reads an `HH:MM` value on a half hour (00:00 to 24:00) as minutes since
 * midnight. Returns `null` for anything else.
 */
export function parseHalfHour(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  const total = Number(match[1]) * 60 + Number(match[2]);

  if (Number(match[2]) % 30 !== 0 || total > 1440) {
    return null;
  }

  return total;
}

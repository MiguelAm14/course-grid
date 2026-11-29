import type { DiaSemana } from '@course-grid/shared';

/** Labels used by the API for the persisted weekday enum. */
export const WEEKDAY_LABELS: Record<string, DiaSemana> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
};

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

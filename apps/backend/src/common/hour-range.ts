import { BadRequestException } from '@nestjs/common';
import type { HourRange } from '@course-grid/shared';
import { formatMinutes, parseHalfHour } from './time.js';

/** The student's stored range, in minutes since midnight. */
export interface StoredHourRange {
  earliestStartMin: number | null;
  latestEndMin: number | null;
}

/** Formats the stored range as the API contract. */
export function toHourRange(stored: StoredHourRange): HourRange {
  return {
    desde:
      stored.earliestStartMin === null
        ? null
        : formatMinutes(stored.earliestStartMin),
    hasta:
      stored.latestEndMin === null ? null : formatMinutes(stored.latestEndMin),
  };
}

function parseLimit(value: unknown, field: string): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const minutes = typeof value === 'string' ? parseHalfHour(value) : null;

  if (minutes === null) {
    throw new BadRequestException(
      `El campo ${field} debe ser una hora HH:MM en punto o y media, o null.`,
    );
  }

  return minutes;
}

/** Validates the body of `PUT /api/preferences/hours`. */
export function parseHourRange(body: unknown): StoredHourRange {
  const raw = (body ?? {}) as Record<string, unknown>;
  const earliestStartMin = parseLimit(raw.desde, 'desde');
  const latestEndMin = parseLimit(raw.hasta, 'hasta');

  if (
    earliestStartMin !== null &&
    latestEndMin !== null &&
    earliestStartMin >= latestEndMin
  ) {
    throw new BadRequestException(
      'La hora de entrada debe ser anterior a la hora de salida.',
    );
  }

  return { earliestStartMin, latestEndMin };
}

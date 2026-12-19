import { BadRequestException } from '@nestjs/common';
import type { HourRange, Shift } from '@course-grid/shared';
import { formatMinutes, parseHalfHour } from './time.js';

/** The student's stored range, in minutes since midnight. */
export interface StoredHourRange {
  earliestStartMin: number | null;
  latestEndMin: number | null;
}

/** «Mañana» is leaving by 15:00. */
export const MORNING_END_MIN = 900;
/** «Tarde» is entering from 12:00. */
export const AFTERNOON_START_MIN = 720;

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

/** The range that replaces each old shift value. */
export function rangeFromShift(shift: Shift): StoredHourRange {
  switch (shift) {
    case 'MORNING':
      return { earliestStartMin: null, latestEndMin: MORNING_END_MIN };
    case 'AFTERNOON':
      return { earliestStartMin: AFTERNOON_START_MIN, latestEndMin: null };
    case 'ANY':
      return { earliestStartMin: null, latestEndMin: null };
  }
}

/**
 * Derives the old shift from the range. Only the two ranges the shift can
 * produce map to a shift; anything else is `ANY`.
 */
export function shiftFromRange(stored: StoredHourRange): Shift {
  if (
    stored.earliestStartMin === null &&
    stored.latestEndMin === MORNING_END_MIN
  ) {
    return 'MORNING';
  }

  if (
    stored.earliestStartMin === AFTERNOON_START_MIN &&
    stored.latestEndMin === null
  ) {
    return 'AFTERNOON';
  }

  return 'ANY';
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

import { BadRequestException } from '@nestjs/common';
import type { ScheduleSort } from '@course-grid/shared';
import {
  parseHalfHour,
  WEEKDAY_BY_LABEL,
  WEEKDAY_ORDER,
} from '../common/time.js';
import type { BlockedTimeMinutes } from './schedule-engine.js';

/** Most blocked times a single request may carry. */
export const MAX_BLOCKED_TIMES = 10;
/** Largest weekly free time the panel can ask for (40 hours). */
export const MAX_FREE_MINUTES_LIMIT = 2400;

/** Panel settings of one generation request. They are never stored. */
export interface ScheduleSettings {
  limit: number | undefined;
  sort: ScheduleSort | null;
  maxFreeMinutes: number | null;
  blockedTimes: BlockedTimeMinutes[];
  droppedSubjectIds: string[];
  pinnedOfferingIds: string[];
  /** Subjects the student marked to accept overlap in the extra hour. */
  overlapSubjectIds: string[];
}

const SORTS: readonly ScheduleSort[] = [
  'EARLIEST_EXIT',
  'LATEST_ENTRY',
  'LEAST_FREE',
];

const ALL_WEEKDAYS = Object.keys(WEEKDAY_ORDER);

function isSort(value: unknown): value is ScheduleSort {
  return (
    typeof value === 'string' && (SORTS as readonly string[]).includes(value)
  );
}

function parseIds(value: unknown, field: string): string[] {
  if (value === undefined) {
    return [];
  }

  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== 'string' || item === '')
  ) {
    throw new BadRequestException(
      `El campo ${field} debe ser una lista de identificadores.`,
    );
  }

  if (new Set(value).size !== value.length) {
    throw new BadRequestException(`El campo ${field} no admite repetidos.`);
  }

  return value as string[];
}

function parseBlockedTime(value: unknown, index: number): BlockedTimeMinutes {
  const raw = (value ?? {}) as Record<string, unknown>;
  const where = `El horario apartado ${index + 1}`;
  const startMin =
    typeof raw.desde === 'string' ? parseHalfHour(raw.desde) : null;
  const endMin =
    typeof raw.hasta === 'string' ? parseHalfHour(raw.hasta) : null;

  if (startMin === null || endMin === null) {
    throw new BadRequestException(
      `${where} necesita horas HH:MM en punto o y media.`,
    );
  }

  if (startMin >= endMin) {
    throw new BadRequestException(`${where} debe empezar antes de terminar.`);
  }

  if (raw.dias !== undefined && !Array.isArray(raw.dias)) {
    throw new BadRequestException(`${where} necesita una lista de días.`);
  }

  const labels = (raw.dias ?? []) as unknown[];
  const weekdays = labels.map((label) =>
    typeof label === 'string' ? WEEKDAY_BY_LABEL[label] : undefined,
  );

  if (weekdays.some((weekday) => weekday === undefined)) {
    throw new BadRequestException(`${where} tiene un día desconocido.`);
  }

  if (new Set(weekdays).size !== weekdays.length) {
    throw new BadRequestException(`${where} repite un día.`);
  }

  return {
    startMin,
    endMin,
    weekdays:
      weekdays.length === 0 ? [...ALL_WEEKDAYS] : (weekdays as string[]),
  };
}

/**
 * Validates the body of `POST /api/schedules/generate` and turns it into engine
 * settings. A missing body or missing fields mean no setting at all.
 */
export function parseScheduleSettings(body: unknown): ScheduleSettings {
  const raw = (body ?? {}) as Record<string, unknown>;

  if (
    raw.limit !== undefined &&
    (typeof raw.limit !== 'number' ||
      !Number.isInteger(raw.limit) ||
      raw.limit <= 0)
  ) {
    throw new BadRequestException('El límite debe ser un entero positivo.');
  }

  if (raw.sort !== undefined && raw.sort !== null && !isSort(raw.sort)) {
    throw new BadRequestException(
      'El orden debe ser EARLIEST_EXIT, LATEST_ENTRY, LEAST_FREE o null.',
    );
  }

  if (
    raw.maxFreeMinutes !== undefined &&
    raw.maxFreeMinutes !== null &&
    (typeof raw.maxFreeMinutes !== 'number' ||
      !Number.isInteger(raw.maxFreeMinutes) ||
      raw.maxFreeMinutes < 0 ||
      raw.maxFreeMinutes > MAX_FREE_MINUTES_LIMIT)
  ) {
    throw new BadRequestException(
      `El tiempo libre máximo debe ser un entero de 0 a ${MAX_FREE_MINUTES_LIMIT} minutos, o null.`,
    );
  }

  if (raw.blockedTimes !== undefined && !Array.isArray(raw.blockedTimes)) {
    throw new BadRequestException(
      'Los horarios apartados deben ser una lista.',
    );
  }

  const blockedRaw = (raw.blockedTimes ?? []) as unknown[];

  if (blockedRaw.length > MAX_BLOCKED_TIMES) {
    throw new BadRequestException(
      `Se admiten como máximo ${MAX_BLOCKED_TIMES} horarios apartados.`,
    );
  }

  return {
    limit: raw.limit as number | undefined,
    sort: (raw.sort as ScheduleSort | null | undefined) ?? null,
    maxFreeMinutes: (raw.maxFreeMinutes as number | null | undefined) ?? null,
    blockedTimes: blockedRaw.map(parseBlockedTime),
    droppedSubjectIds: parseIds(raw.droppedSubjectIds, 'droppedSubjectIds'),
    pinnedOfferingIds: parseIds(raw.pinnedOfferingIds, 'pinnedOfferingIds'),
    overlapSubjectIds: parseIds(raw.overlapSubjectIds, 'overlapSubjectIds'),
  };
}

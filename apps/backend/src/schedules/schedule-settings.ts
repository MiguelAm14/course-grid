import { BadRequestException } from '@nestjs/common';
import type { ScheduleSort } from '@course-grid/shared';

/** Panel settings of one generation request. They are never stored. */
export interface ScheduleSettings {
  limit: number | undefined;
  sort: ScheduleSort | null;
}

const SORTS: readonly ScheduleSort[] = [
  'EARLIEST_EXIT',
  'LATEST_ENTRY',
  'LEAST_FREE',
];

function isSort(value: unknown): value is ScheduleSort {
  return (
    typeof value === 'string' && (SORTS as readonly string[]).includes(value)
  );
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

  return {
    limit: raw.limit as number | undefined,
    sort: (raw.sort as ScheduleSort | null | undefined) ?? null,
  };
}

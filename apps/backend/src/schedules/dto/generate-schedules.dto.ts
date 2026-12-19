import type { BlockedTime, ScheduleSort } from '@course-grid/shared';

/** Body of `POST /api/schedules/generate`. */
export class GenerateSchedulesDto {
  limit?: number;
  sort?: ScheduleSort | null;
  maxFreeMinutes?: number | null;
  blockedTimes?: BlockedTime[];
  droppedSubjectIds?: string[];
  pinnedOfferingIds?: string[];
  overlapSubjectIds?: string[];
}

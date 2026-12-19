import type { ScheduleSort } from '@course-grid/shared';

/** Body of `POST /api/schedules/generate`. */
export class GenerateSchedulesDto {
  limit?: number;
  sort?: ScheduleSort | null;
}

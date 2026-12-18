import type { RenameScheduleRequest } from '@course-grid/shared';

/** Body of `PATCH /api/saved-schedules/:id`. */
export class RenameScheduleDto implements RenameScheduleRequest {
  name!: string;
}

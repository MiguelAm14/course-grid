import type { SaveScheduleRequest } from '@course-grid/shared';

/** Body of `POST /api/saved-schedules`. */
export class SaveScheduleDto implements SaveScheduleRequest {
  name!: string;
  offeringIds!: string[];
}

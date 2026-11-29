import type { Shift } from '@course-grid/shared';

/** Body of `PUT /api/preferences/shift`. */
export class UpdateShiftDto {
  shift!: Shift;
}

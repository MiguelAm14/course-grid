import type { AccountPlanRequest } from '@course-grid/shared';

/** Body of `PUT /api/account/plan`. */
export class UpdateAccountPlanDto implements AccountPlanRequest {
  plan!: string;
}

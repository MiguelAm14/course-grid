import type { UpdateApprovalRequest } from '@course-grid/shared';

/** Body of `PUT /api/progress/subjects/:subjectId/approval`. */
export class UpdateApprovalDto implements UpdateApprovalRequest {
  approved!: boolean;
}

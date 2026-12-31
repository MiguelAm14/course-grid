import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import type {
  ApprovalResponse,
  AuthUser,
  ProgressResponse,
} from '@course-grid/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { requirePlan } from '../common/student-plan.js';
import { UpdateApprovalDto } from './dto/update-approval.dto.js';
import { ProgressService } from './progress.service.js';

/** Visual progress over the catalog for the authenticated student. */
@Controller('progress')
@UseGuards(JwtAuthGuard)
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  /**
   * Lists the subjects of the student's career with their approval state. The
   * career comes from the account; a `?plan` sent by an old client is ignored.
   */
  @Get('subjects')
  async listSubjects(@CurrentUser() user: AuthUser): Promise<ProgressResponse> {
    return this.progress.listSubjects(requirePlan(user), user.id);
  }

  /** Marks or unmarks a subject; the operation is idempotent. */
  @Put('subjects/:subjectId/approval')
  async setApproval(
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @Body() dto: UpdateApprovalDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ApprovalResponse> {
    if (typeof dto?.approved !== 'boolean') {
      throw new BadRequestException('El campo approved debe ser booleano.');
    }

    return this.progress.setApproval(
      subjectId,
      user.id,
      dto.approved,
      requirePlan(user),
    );
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import type {
  AuthUser,
  ExclusionResponse,
  HourRangePayload,
  PreferencesResponse,
  SelectionResponse,
} from '@course-grid/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { parseHourRange } from '../common/hour-range.js';
import { requirePlan } from '../common/student-plan.js';
import { UpdateHoursDto } from './dto/update-hours.dto.js';
import { PreferencesService } from './preferences.service.js';

/** Cart, professor exclusions and hour range of the student. */
@Controller('preferences')
@UseGuards(JwtAuthGuard)
export class PreferencesController {
  constructor(private readonly preferences: PreferencesService) {}

  /** Returns the complete preferences of the authenticated user. */
  @Get()
  async getPreferences(
    @CurrentUser() user: AuthUser,
  ): Promise<PreferencesResponse> {
    return this.preferences.getPreferences(user.id, requirePlan(user));
  }

  /** Adds a subject to the cart; the operation is idempotent. */
  @Put('subjects/:subjectId')
  async addSelection(
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SelectionResponse> {
    return this.preferences.addSelection(subjectId, user.id, requirePlan(user));
  }

  /** Removes a subject from the cart; the operation is idempotent. */
  @Delete('subjects/:subjectId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeSelection(
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.preferences.removeSelection(subjectId, user.id);
  }

  /** Excludes a professor from a subject; the operation is idempotent. */
  @Put('subjects/:subjectId/exclusions/:professorId')
  async addExclusion(
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @Param('professorId', new ParseUUIDPipe()) professorId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<ExclusionResponse> {
    return this.preferences.addExclusion(
      subjectId,
      professorId,
      user.id,
      requirePlan(user),
    );
  }

  /** Re-enables a professor; the operation is idempotent. */
  @Delete('subjects/:subjectId/exclusions/:professorId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeExclusion(
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @Param('professorId', new ParseUUIDPipe()) professorId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.preferences.removeExclusion(subjectId, professorId, user.id);
  }

  /** Stores the hour range of the user: «entro después de», «salgo antes de». */
  @Put('hours')
  async updateHours(
    @Body() dto: UpdateHoursDto,
    @CurrentUser() user: AuthUser,
  ): Promise<HourRangePayload> {
    return this.preferences.setHours(user.id, parseHourRange(dto));
  }
}

import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, ScheduleGenerationResponse } from '@course-grid/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { requirePlan } from '../common/student-plan.js';
import { GenerateSchedulesDto } from './dto/generate-schedules.dto.js';
import { parseScheduleSettings } from './schedule-settings.js';
import { SchedulesService } from './schedules.service.js';

/** Generates non-overlapping schedules for the authenticated student. */
@Controller('schedules')
@UseGuards(JwtAuthGuard)
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  /** Generates every valid combination from the stored preferences. */
  @Post('generate')
  @HttpCode(HttpStatus.OK)
  async generate(
    @Body() dto: GenerateSchedulesDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ScheduleGenerationResponse> {
    return this.schedules.generate(
      user.id,
      requirePlan(user),
      parseScheduleSettings(dto),
    );
  }
}

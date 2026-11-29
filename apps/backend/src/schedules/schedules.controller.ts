import {
  BadRequestException,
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
import { GenerateSchedulesDto } from './dto/generate-schedules.dto.js';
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
    if (
      dto?.limit !== undefined &&
      (!Number.isInteger(dto.limit) || dto.limit <= 0)
    ) {
      throw new BadRequestException('El límite debe ser un entero positivo.');
    }

    return this.schedules.generate(user.id, dto?.limit);
  }
}

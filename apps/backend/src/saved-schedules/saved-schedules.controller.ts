import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, SavedScheduleResponse } from '@course-grid/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { requirePlan } from '../common/student-plan.js';
import { RenameScheduleDto } from './dto/rename-schedule.dto.js';
import { SaveScheduleDto } from './dto/save-schedule.dto.js';
import { SavedSchedulesService } from './saved-schedules.service.js';

/** Favorite schedules owned by the authenticated student. */
@Controller('saved-schedules')
@UseGuards(JwtAuthGuard)
export class SavedSchedulesController {
  constructor(private readonly savedSchedules: SavedSchedulesService) {}

  /** Saves a generated combination as a favorite schedule. */
  @Post()
  async save(
    @Body() dto: SaveScheduleDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SavedScheduleResponse> {
    if (
      typeof dto?.name !== 'string' ||
      !dto.name.trim() ||
      !Array.isArray(dto.offeringIds) ||
      dto.offeringIds.length === 0
    ) {
      throw new BadRequestException(
        'El nombre y al menos una sección son obligatorios.',
      );
    }

    return this.savedSchedules.save(user.id, dto, requirePlan(user));
  }

  /** Lists the schedules owned by the authenticated student. */
  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<SavedScheduleResponse[]> {
    return this.savedSchedules.list(user.id, requirePlan(user));
  }

  /** Renames one of the schedules owned by the authenticated student. */
  @Patch(':id')
  async rename(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RenameScheduleDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SavedScheduleResponse> {
    return this.savedSchedules.rename(user.id, id, dto?.name);
  }

  /** Deletes one of the schedules owned by the authenticated student. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.savedSchedules.remove(user.id, id);
  }
}

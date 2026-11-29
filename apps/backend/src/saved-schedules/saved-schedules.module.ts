import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SavedSchedulesController } from './saved-schedules.controller.js';
import { SavedSchedulesService } from './saved-schedules.service.js';

/** Favorite schedules owned by the student. */
@Module({
  imports: [AuthModule],
  controllers: [SavedSchedulesController],
  providers: [SavedSchedulesService],
})
export class SavedSchedulesModule {}

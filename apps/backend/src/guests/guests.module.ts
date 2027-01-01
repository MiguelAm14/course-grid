import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ScraperAccessGuard } from '../scraper/guards/scraper-access.guard.js';
import { GuestCleanupService } from './guest-cleanup.service.js';
import { GuestsController } from './guests.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [GuestsController],
  providers: [GuestCleanupService, ScraperAccessGuard],
})
export class GuestsModule {}

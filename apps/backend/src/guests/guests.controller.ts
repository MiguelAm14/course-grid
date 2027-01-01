import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { GuestCleanupResponse } from '@course-grid/shared';
import { ScraperAccessGuard } from '../scraper/guards/scraper-access.guard.js';
import { GuestCleanupService } from './guest-cleanup.service.js';

/** Trigger of the guest cleanup for the scheduled workflow. */
@Controller('guests')
export class GuestsController {
  constructor(private readonly cleanup: GuestCleanupService) {}

  @Post('cleanup')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ScraperAccessGuard)
  async run(): Promise<GuestCleanupResponse> {
    return { deleted: await this.cleanup.deleteInactive() };
  }
}

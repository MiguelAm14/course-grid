import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type {
  ScrapeRunSummary,
  ScrapeStatusResponse,
} from '@course-grid/shared';
import { ScrapeTrigger } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RefreshCatalogDto } from './dto/refresh-catalog.dto.js';
import { ScraperStatusQueryDto } from './dto/scraper-status-query.dto.js';
import {
  ScraperAccessGuard,
  type RefreshKeyRequest,
} from './guards/scraper-access.guard.js';
import { ScraperAdminGuard } from './guards/scraper-admin.guard.js';
import { toHttpException } from './scrape-error.js';
import { ScrapeRunService } from './scrape-run.service.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';

@Controller('scraper')
export class ScraperController {
  constructor(
    private readonly refreshService: ScraperRefreshService,
    private readonly runs: ScrapeRunService,
  ) {}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ScraperAccessGuard)
  async refresh(
    @Body() dto: RefreshCatalogDto,
    @Req() request: RefreshKeyRequest,
  ): Promise<ScrapeRunSummary> {
    const planCode = dto?.ddlPlan?.trim();
    if (!planCode) {
      throw new BadRequestException('El parámetro ddlPlan es obligatorio.');
    }

    const force = dto.force === true;
    // The scheduled job uses the key; a forced run is always someone's choice.
    const triggeredBy =
      request.refreshKeyAuth === true && !force
        ? ScrapeTrigger.SCHEDULED
        : ScrapeTrigger.MANUAL;

    try {
      return await this.refreshService.refresh(planCode, {
        triggeredBy,
        force,
      });
    } catch (error) {
      throw toHttpException(error);
    }
  }

  @Get('status')
  @UseGuards(JwtAuthGuard, ScraperAdminGuard)
  getStatus(
    @Query() query: ScraperStatusQueryDto,
  ): Promise<ScrapeStatusResponse> {
    const planCode = query.plan?.trim();
    if (!planCode) {
      throw new BadRequestException('El parámetro plan es obligatorio.');
    }

    return this.runs.getStatus(planCode);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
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
  @UseGuards(JwtAuthGuard, ScraperAdminGuard)
  async refresh(@Body() dto: RefreshCatalogDto): Promise<ScrapeRunSummary> {
    const planCode = dto?.ddlPlan?.trim();
    if (!planCode) {
      throw new BadRequestException('El parámetro ddlPlan es obligatorio.');
    }

    try {
      return await this.refreshService.refresh(planCode, {
        triggeredBy: ScrapeTrigger.MANUAL,
        force: dto.force === true,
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

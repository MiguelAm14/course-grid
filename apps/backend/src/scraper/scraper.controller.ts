import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { ScrapeRunSummary } from '@course-grid/shared';
import { ScrapeTrigger } from '../generated/prisma/client.js';
import { RefreshCatalogDto } from './dto/refresh-catalog.dto.js';
import { ScraperAdminGuard } from './guards/scraper-admin.guard.js';
import { ScrapeError } from './scrape-error.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';

@Controller('scraper')
export class ScraperController {
  constructor(private readonly refreshService: ScraperRefreshService) {}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ScraperAdminGuard)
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
      throw this.toHttpException(error);
    }
  }

  private toHttpException(error: unknown): HttpException {
    if (error instanceof HttpException) {
      return error;
    }

    if (error instanceof ScrapeError) {
      switch (error.code) {
        case 'ALREADY_RUNNING':
          return new ConflictException(error.message);
        case 'PORTAL_UNAVAILABLE':
        case 'EMPTY_RESULT':
          return new BadGatewayException(error.message);
        default:
          return new InternalServerErrorException(error.message);
      }
    }

    return new InternalServerErrorException(
      'No se pudo actualizar el catálogo.',
    );
  }
}

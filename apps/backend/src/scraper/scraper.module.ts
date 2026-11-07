import { Module } from '@nestjs/common';
import { AspNetFormClient } from './aspnet-form.client.js';
import { CatalogPersistenceService } from './catalog-persistence.service.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { HorariosScraperService } from './horarios-scraper.service.js';
import { ScraperAdminGuard } from './guards/scraper-admin.guard.js';
import { ScrapeRunService } from './scrape-run.service.js';
import { ScrapeSchedulerService } from './scrape-scheduler.service.js';
import { ScraperController } from './scraper.controller.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';

@Module({
  controllers: [ScraperController],
  providers: [
    AspNetFormClient,
    HorariosHtmlParser,
    HorariosScraperService,
    ScrapeRunService,
    CatalogPersistenceService,
    ScraperRefreshService,
    ScrapeSchedulerService,
    ScraperAdminGuard,
  ],
  exports: [HorariosScraperService, ScrapeRunService, ScraperRefreshService],
})
export class ScraperModule {}

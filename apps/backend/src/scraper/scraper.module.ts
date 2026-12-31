import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogPersistenceService } from './catalog-persistence.service.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { HorariosScraperService } from './horarios-scraper.service.js';
import { PortalPacer } from './portal-pacer.js';
import { PortalClient } from './portal.client.js';
import { ScraperAccessGuard } from './guards/scraper-access.guard.js';
import { ScraperAdminGuard } from './guards/scraper-admin.guard.js';
import { ScrapeRunService } from './scrape-run.service.js';
import { ScrapeSchedulerService } from './scrape-scheduler.service.js';
import { ScraperController } from './scraper.controller.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ScraperController],
  providers: [
    HorariosHtmlParser,
    PortalPacer,
    PortalClient,
    HorariosScraperService,
    ScrapeRunService,
    CatalogPersistenceService,
    ScraperRefreshService,
    ScrapeSchedulerService,
    ScraperAdminGuard,
    ScraperAccessGuard,
  ],
  exports: [HorariosScraperService, ScrapeRunService, ScraperRefreshService],
})
export class ScraperModule {}

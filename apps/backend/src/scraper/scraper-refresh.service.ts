import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ScrapeRunSummary } from '@course-grid/shared';
import { ScrapeTrigger } from '../generated/prisma/client.js';
import type { ScrapeRun } from '../generated/prisma/client.js';
import { normalizeOfferings } from './catalog-mapper.js';
import { CatalogPersistenceService } from './catalog-persistence.service.js';
import { isCacheStale } from './cache-policy.js';
import { HorariosScraperService } from './horarios-scraper.service.js';
import { classifyScrapeError, ScrapeError } from './scrape-error.js';
import { ScrapeRunService } from './scrape-run.service.js';
import { loadScraperConfig } from './scraper.config.js';

export interface RefreshOptions {
  triggeredBy: ScrapeTrigger;
  /** Ignores the 24 h cache and always queries the portal. */
  force?: boolean;
}

/**
 * Orchestrates a catalog refresh: cache check, scraping, normalization,
 * persistence and the `ScrapeRun` lifecycle.
 */
@Injectable()
export class ScraperRefreshService {
  private readonly logger = new Logger(ScraperRefreshService.name);

  constructor(
    private readonly scraper: HorariosScraperService,
    private readonly runs: ScrapeRunService,
    private readonly persistence: CatalogPersistenceService,
    private readonly config: ConfigService,
  ) {}

  async refresh(
    planCode: string,
    options: RefreshOptions,
  ): Promise<ScrapeRunSummary> {
    const plan = await this.runs.ensurePlan(planCode);
    const settings = loadScraperConfig(this.config);
    const lastSuccessAt = await this.runs.latestSuccessAt(plan.id);

    if (
      !options.force &&
      !isCacheStale(lastSuccessAt, settings.cacheTtlHours)
    ) {
      const cachedRun = await this.runs.latestSuccessfulRun(plan.id);
      if (cachedRun) {
        this.logger.log(
          `Cache hit for plan ${plan.code}; returning run ${cachedRun.id}`,
        );
        return this.runs.toSummary(cachedRun, plan.code, true);
      }
    }

    await this.runs.recoverStaleRuns(plan.id, settings.staleRunMinutes);
    const runId = await this.runs.startRunForPlan(plan.id, options.triggeredBy);
    const startedAt = Date.now();

    let finishedRun: ScrapeRun | null = null;

    try {
      const rawOfferings = await this.scraper.consultar({ ddlPlan: plan.code });
      const normalized = normalizeOfferings(rawOfferings);

      this.logger.log(
        `Scrape ${runId} for plan ${plan.code}: ${rawOfferings.length} raw, ` +
          `${normalized.offerings.length} valid, ` +
          `${normalized.skippedSessions} sessions skipped`,
      );

      if (normalized.offerings.length === 0) {
        throw new ScrapeError(
          'EMPTY_RESULT',
          'El portal no devolvió ofertas válidas.',
        );
      }

      const counts = await this.persistence.persist(
        plan.code,
        normalized.offerings,
      );
      finishedRun = await this.runs.finishSuccess(runId, counts);

      this.logger.log(
        `Scrape ${runId} succeeded in ${Date.now() - startedAt} ms: ` +
          `${counts.offeringsFound} found, ${counts.offeringsNew} new, ` +
          `${counts.offeringsUpdated} updated, ` +
          `${counts.offeringsDeactivated} deactivated`,
      );
    } catch (error) {
      const { code, message } = classifyScrapeError(error);

      try {
        await this.runs.finishFailure(runId, code, message);
      } catch (finishError) {
        this.logger.error(
          `Could not mark run ${runId} as failed: ${String(finishError)}`,
        );
      }

      this.logger.error(
        `Scrape ${runId} failed for plan ${plan.code} in ` +
          `${Date.now() - startedAt} ms: ${code} - ${message}`,
      );

      throw error instanceof ScrapeError
        ? error
        : new ScrapeError(code, message, error);
    }

    if (!finishedRun) {
      throw new ScrapeError(
        'INTERNAL_ERROR',
        `La corrida ${runId} terminó sin un resultado persistido.`,
      );
    }

    return this.runs.toSummary(finishedRun, plan.code, false);
  }
}

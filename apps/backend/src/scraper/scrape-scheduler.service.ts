import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ScrapeStatus, ScrapeTrigger } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isCacheStale } from './cache-policy.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';
import { loadScraperConfig } from './scraper.config.js';

/**
 * Refreshes stale plans once per hour. The 24 h TTL is evaluated per plan using
 * its latest successful run, so a healthy plan is never scraped early.
 */
@Injectable()
export class ScrapeSchedulerService {
  private readonly logger = new Logger(ScrapeSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly refresh: ScraperRefreshService,
    private readonly config: ConfigService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async handleCron(): Promise<void> {
    await this.refreshStalePlans();
  }

  /** Refreshes every stale plan and returns how many were refreshed. */
  async refreshStalePlans(now: Date = new Date()): Promise<number> {
    const settings = loadScraperConfig(this.config);

    if (!settings.refreshEnabled) {
      this.logger.debug('Automatic catalog refresh is disabled.');
      return 0;
    }

    const plans = await this.prisma.academicPlan.findMany({
      select: { id: true, code: true },
      orderBy: { code: 'asc' },
    });

    if (plans.length === 0) {
      this.logger.debug('No academic plans to refresh yet.');
      return 0;
    }

    const successes = await this.prisma.scrapeRun.findMany({
      where: {
        planId: { in: plans.map((plan) => plan.id) },
        status: ScrapeStatus.SUCCESS,
      },
      orderBy: { startedAt: 'desc' },
      select: { planId: true, startedAt: true },
    });

    const lastSuccessByPlan = new Map<string, Date>();
    for (const run of successes) {
      if (!lastSuccessByPlan.has(run.planId)) {
        lastSuccessByPlan.set(run.planId, run.startedAt);
      }
    }

    const stalePlans = plans.filter((plan) =>
      isCacheStale(
        lastSuccessByPlan.get(plan.id) ?? null,
        settings.cacheTtlHours,
        now,
      ),
    );

    let refreshed = 0;

    for (const plan of stalePlans) {
      try {
        await this.refresh.refresh(plan.code, {
          triggeredBy: ScrapeTrigger.SCHEDULED,
        });
        refreshed += 1;
      } catch (error) {
        this.logger.error(
          `Scheduled refresh failed for plan ${plan.code}: ` +
            `${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (refreshed > 0) {
      this.logger.log(`Refreshed ${refreshed} stale plan(s).`);
    }

    return refreshed;
  }
}

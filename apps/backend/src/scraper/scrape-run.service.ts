import { Injectable } from '@nestjs/common';
import type {
  ScrapeErrorCode,
  ScrapeRunCounts,
  ScrapeRunSummary,
} from '@course-grid/shared';
import { ScrapeStatus, ScrapeTrigger } from '../generated/prisma/client.js';
import type { ScrapeRun } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  formatErrorMessage,
  parseErrorMessage,
  ScrapeError,
} from './scrape-error.js';

/** Creates and closes `ScrapeRun` rows and reads cache metadata. */
@Injectable()
export class ScrapeRunService {
  constructor(private readonly prisma: PrismaService) {}

  /** Finds or creates the academic plan for a `ddlPlan` code. */
  async ensurePlan(planCode: string): Promise<{ id: string; code: string }> {
    const code = planCode.trim();
    if (!code) {
      throw new ScrapeError(
        'INTERNAL_ERROR',
        'El código del plan es obligatorio.',
      );
    }

    return this.prisma.academicPlan.upsert({
      where: { code },
      update: {},
      create: { code },
      select: { id: true, code: true },
    });
  }

  /** Starts a run for a plan that already exists. */
  async startRunForPlan(
    planId: string,
    triggeredBy: ScrapeTrigger,
  ): Promise<string> {
    const run = await this.prisma.scrapeRun.create({
      data: { planId, triggeredBy },
      select: { id: true },
    });
    return run.id;
  }

  /** Ensures the plan exists and starts a run for it. */
  async startRun(
    planCode: string,
    triggeredBy: ScrapeTrigger,
  ): Promise<{ planId: string; runId: string }> {
    const plan = await this.ensurePlan(planCode);
    const runId = await this.startRunForPlan(plan.id, triggeredBy);
    return { planId: plan.id, runId };
  }

  /** Marks a run as successful and stores its counts. */
  async finishSuccess(
    runId: string,
    counts: ScrapeRunCounts,
  ): Promise<ScrapeRun> {
    return this.prisma.scrapeRun.update({
      where: { id: runId },
      data: {
        status: ScrapeStatus.SUCCESS,
        finishedAt: new Date(),
        offeringsFound: counts.offeringsFound,
        offeringsNew: counts.offeringsNew,
        offeringsUpdated: counts.offeringsUpdated,
        offeringsDeactivated: counts.offeringsDeactivated,
      },
    });
  }

  /** Marks a run as failed. The code is stored as a message prefix. */
  async finishFailure(
    runId: string,
    code: ScrapeErrorCode | null,
    message: string,
  ): Promise<ScrapeRun> {
    return this.prisma.scrapeRun.update({
      where: { id: runId },
      data: {
        status: ScrapeStatus.FAILED,
        finishedAt: new Date(),
        errorMessage: code ? formatErrorMessage(code, message) : message,
      },
    });
  }

  /** Timestamp of the latest successful run, or `null` if there is none. */
  async latestSuccessAt(planId: string): Promise<Date | null> {
    const run = await this.prisma.scrapeRun.findFirst({
      where: { planId, status: ScrapeStatus.SUCCESS },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    return run?.startedAt ?? null;
  }

  /** Latest successful run, used to answer cached refreshes. */
  async latestSuccessfulRun(planId: string): Promise<ScrapeRun | null> {
    return this.prisma.scrapeRun.findFirst({
      where: { planId, status: ScrapeStatus.SUCCESS },
      orderBy: { startedAt: 'desc' },
    });
  }

  /** Latest run of any status. */
  async latestRun(planId: string): Promise<ScrapeRun | null> {
    return this.prisma.scrapeRun.findFirst({
      where: { planId },
      orderBy: { startedAt: 'desc' },
    });
  }

  /** Marks orphaned RUNNING runs as failed. Returns how many were recovered. */
  async recoverStaleRuns(
    planId: string,
    olderThanMinutes: number,
  ): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);

    const result = await this.prisma.scrapeRun.updateMany({
      where: {
        planId,
        status: ScrapeStatus.RUNNING,
        startedAt: { lt: cutoff },
      },
      data: {
        status: ScrapeStatus.FAILED,
        finishedAt: new Date(),
        errorMessage: formatErrorMessage(
          'STALE_RUN_RECOVERED',
          'La corrida quedó huérfana y se marcó como fallida.',
        ),
      },
    });

    return result.count;
  }

  /** Maps a database row to the shared API contract. */
  toSummary(
    run: ScrapeRun,
    planCode: string,
    cached = false,
  ): ScrapeRunSummary {
    const { code, message } = parseErrorMessage(run.errorMessage);

    return {
      runId: run.id,
      plan: planCode,
      status: run.status,
      triggeredBy: run.triggeredBy,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      counts: {
        offeringsFound: run.offeringsFound,
        offeringsNew: run.offeringsNew,
        offeringsUpdated: run.offeringsUpdated,
        offeringsDeactivated: run.offeringsDeactivated,
      },
      cached,
      errorCode: code,
      errorMessage: message,
    };
  }
}

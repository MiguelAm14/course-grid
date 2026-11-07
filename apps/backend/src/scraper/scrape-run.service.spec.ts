import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrapeStatus, ScrapeTrigger } from '../generated/prisma/client.js';
import type { ScrapeRun } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ScrapeRunService } from './scrape-run.service.js';

function run(overrides: Partial<ScrapeRun> = {}): ScrapeRun {
  return {
    id: 'run-1',
    planId: 'plan-1',
    status: ScrapeStatus.SUCCESS,
    triggeredBy: ScrapeTrigger.MANUAL,
    startedAt: new Date('2026-11-06T10:00:00.000Z'),
    finishedAt: new Date('2026-11-06T10:01:00.000Z'),
    offeringsFound: 10,
    offeringsNew: 2,
    offeringsUpdated: 8,
    offeringsDeactivated: 1,
    errorMessage: null,
    ...overrides,
  };
}

describe('ScrapeRunService', () => {
  const prisma = {
    academicPlan: { upsert: vi.fn(), findUnique: vi.fn() },
    scrapeRun: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  let service: ScrapeRunService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScrapeRunService(
      prisma as unknown as PrismaService,
      new ConfigService({ SCRAPER_CACHE_TTL_HOURS: '24' }),
    );
  });

  describe('ensurePlan', () => {
    it('trims the code and upserts the plan', async () => {
      prisma.academicPlan.upsert.mockResolvedValue({ id: 'plan-1', code: 'a' });

      await expect(service.ensurePlan('  a ')).resolves.toEqual({
        id: 'plan-1',
        code: 'a',
      });

      expect(prisma.academicPlan.upsert).toHaveBeenCalledWith({
        where: { code: 'a' },
        update: {},
        create: { code: 'a' },
        select: { id: true, code: true },
      });
    });

    it('rejects an empty plan code', async () => {
      await expect(service.ensurePlan('  ')).rejects.toMatchObject({
        code: 'INTERNAL_ERROR',
      });
      expect(prisma.academicPlan.upsert).not.toHaveBeenCalled();
    });
  });

  it('startRun ensures the plan and creates a RUNNING run', async () => {
    prisma.academicPlan.upsert.mockResolvedValue({ id: 'plan-1', code: 'a' });
    prisma.scrapeRun.create.mockResolvedValue({ id: 'run-1' });

    await expect(service.startRun('a', ScrapeTrigger.MANUAL)).resolves.toEqual({
      planId: 'plan-1',
      runId: 'run-1',
    });

    expect(prisma.scrapeRun.create).toHaveBeenCalledWith({
      data: { planId: 'plan-1', triggeredBy: ScrapeTrigger.MANUAL },
      select: { id: true },
    });
  });

  it('finishSuccess stores status, timestamp and counts', async () => {
    prisma.scrapeRun.update.mockResolvedValue(run());

    await service.finishSuccess('run-1', {
      offeringsFound: 10,
      offeringsNew: 2,
      offeringsUpdated: 8,
      offeringsDeactivated: 1,
    });

    expect(prisma.scrapeRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: expect.objectContaining({
        status: ScrapeStatus.SUCCESS,
        offeringsFound: 10,
        offeringsNew: 2,
        offeringsUpdated: 8,
        offeringsDeactivated: 1,
        finishedAt: expect.any(Date),
      }),
    });
  });

  it('finishFailure prefixes the error code', async () => {
    prisma.scrapeRun.update.mockResolvedValue(
      run({ status: ScrapeStatus.FAILED }),
    );

    await service.finishFailure('run-1', 'EMPTY_RESULT', 'Sin ofertas');

    expect(prisma.scrapeRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: expect.objectContaining({
        status: ScrapeStatus.FAILED,
        errorMessage: 'EMPTY_RESULT: Sin ofertas',
        finishedAt: expect.any(Date),
      }),
    });
  });

  it('latestSuccessAt returns the most recent success date', async () => {
    prisma.scrapeRun.findFirst.mockResolvedValue({
      startedAt: new Date('2026-11-06T10:00:00.000Z'),
    });

    await expect(service.latestSuccessAt('plan-1')).resolves.toEqual(
      new Date('2026-11-06T10:00:00.000Z'),
    );
    expect(prisma.scrapeRun.findFirst).toHaveBeenCalledWith({
      where: { planId: 'plan-1', status: ScrapeStatus.SUCCESS },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
  });

  it('latestSuccessAt returns null when there is no success', async () => {
    prisma.scrapeRun.findFirst.mockResolvedValue(null);
    await expect(service.latestSuccessAt('plan-1')).resolves.toBeNull();
  });

  it('recovers stale RUNNING runs with a cutoff', async () => {
    prisma.scrapeRun.updateMany.mockResolvedValue({ count: 2 });

    await expect(service.recoverStaleRuns('plan-1', 15)).resolves.toBe(2);

    expect(prisma.scrapeRun.updateMany).toHaveBeenCalledWith({
      where: {
        planId: 'plan-1',
        status: ScrapeStatus.RUNNING,
        startedAt: { lt: expect.any(Date) },
      },
      data: expect.objectContaining({
        status: ScrapeStatus.FAILED,
        errorMessage:
          'STALE_RUN_RECOVERED: La corrida quedó huérfana y se marcó como fallida.',
      }),
    });
  });

  it('toSummary maps the row to the shared contract', () => {
    const summary = service.toSummary(run(), 'a');

    expect(summary).toEqual({
      runId: 'run-1',
      plan: 'a',
      status: 'SUCCESS',
      triggeredBy: 'MANUAL',
      startedAt: '2026-11-06T10:00:00.000Z',
      finishedAt: '2026-11-06T10:01:00.000Z',
      counts: {
        offeringsFound: 10,
        offeringsNew: 2,
        offeringsUpdated: 8,
        offeringsDeactivated: 1,
      },
      cached: false,
      errorCode: null,
      errorMessage: null,
    });
  });

  it('toSummary parses a stored error code', () => {
    const summary = service.toSummary(
      run({
        status: ScrapeStatus.FAILED,
        errorMessage: 'PORTAL_UNAVAILABLE: timeout',
      }),
      'a',
    );

    expect(summary.errorCode).toBe('PORTAL_UNAVAILABLE');
    expect(summary.errorMessage).toBe('timeout');
  });

  describe('getStatus', () => {
    it('returns fresh cache metadata and the latest run', async () => {
      const startedAt = new Date();
      prisma.academicPlan.findUnique.mockResolvedValue({
        id: 'plan-1',
        code: 'a',
      });
      prisma.scrapeRun.findFirst
        .mockResolvedValueOnce({ startedAt })
        .mockResolvedValueOnce(run({ startedAt, finishedAt: startedAt }));

      const status = await service.getStatus(' a ');

      expect(status).toEqual({
        plan: 'a',
        lastSuccessAt: startedAt.toISOString(),
        isStale: false,
        nextRefreshAt: new Date(
          startedAt.getTime() + 24 * 3_600_000,
        ).toISOString(),
        cacheTtlHours: 24,
        lastRun: expect.objectContaining({
          runId: 'run-1',
          status: 'SUCCESS',
          cached: false,
        }),
      });
    });

    it('marks the cache stale when there is no successful run', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue({
        id: 'plan-1',
        code: 'a',
      });
      prisma.scrapeRun.findFirst.mockResolvedValue(null);

      const status = await service.getStatus('a');

      expect(status).toMatchObject({
        plan: 'a',
        lastSuccessAt: null,
        isStale: true,
        nextRefreshAt: null,
        cacheTtlHours: 24,
        lastRun: null,
      });
    });

    it('treats a run older than the TTL as stale', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue({
        id: 'plan-1',
        code: 'a',
      });
      prisma.scrapeRun.findFirst
        .mockResolvedValueOnce({
          startedAt: new Date(Date.now() - 48 * 3_600_000),
        })
        .mockResolvedValueOnce(null);

      const status = await service.getStatus('a');

      expect(status.isStale).toBe(true);
      expect(status.lastSuccessAt).not.toBeNull();
      expect(status.nextRefreshAt).not.toBeNull();
    });

    it('rejects an unknown plan', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue(null);

      await expect(service.getStatus('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects a blank plan before querying', async () => {
      await expect(service.getStatus('  ')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.academicPlan.findUnique).not.toHaveBeenCalled();
    });
  });
});

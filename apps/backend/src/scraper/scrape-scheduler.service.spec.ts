import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrapeStatus, ScrapeTrigger } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ScraperRefreshService } from './scraper-refresh.service.js';
import { ScrapeSchedulerService } from './scrape-scheduler.service.js';

const NOW = new Date('2026-11-06T12:00:00.000Z');
const HOUR = 3_600_000;

describe('ScrapeSchedulerService', () => {
  const prisma = {
    academicPlan: { findMany: vi.fn() },
    scrapeRun: { findMany: vi.fn() },
  };
  const refresh = { refresh: vi.fn() };

  function serviceWith(env: Record<string, string>): ScrapeSchedulerService {
    return new ScrapeSchedulerService(
      prisma as unknown as PrismaService,
      refresh as unknown as ScraperRefreshService,
      new ConfigService(env),
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    prisma.academicPlan.findMany.mockResolvedValue([
      { id: 'plan-a', code: 'a' },
      { id: 'plan-b', code: 'b' },
      { id: 'plan-c', code: 'c' },
    ]);
    prisma.scrapeRun.findMany.mockResolvedValue([
      { planId: 'plan-a', startedAt: new Date(NOW.getTime() - HOUR) },
      { planId: 'plan-b', startedAt: new Date(NOW.getTime() - 48 * HOUR) },
    ]);
    refresh.refresh.mockResolvedValue({});
  });

  it('does nothing when automatic refresh is disabled', async () => {
    const service = serviceWith({ SCRAPER_REFRESH_ENABLED: 'false' });

    await expect(service.refreshStalePlans(NOW)).resolves.toBe(0);
    expect(prisma.academicPlan.findMany).not.toHaveBeenCalled();
    expect(refresh.refresh).not.toHaveBeenCalled();
  });

  it('does nothing when there are no plans', async () => {
    prisma.academicPlan.findMany.mockResolvedValue([]);
    const service = serviceWith({});

    await expect(service.refreshStalePlans(NOW)).resolves.toBe(0);
    expect(prisma.scrapeRun.findMany).not.toHaveBeenCalled();
    expect(refresh.refresh).not.toHaveBeenCalled();
  });

  it('refreshes only stale or never-refreshed plans', async () => {
    const service = serviceWith({ SCRAPER_CACHE_TTL_HOURS: '24' });

    await expect(service.refreshStalePlans(NOW)).resolves.toBe(2);

    expect(refresh.refresh).toHaveBeenCalledTimes(2);
    expect(refresh.refresh).toHaveBeenNthCalledWith(1, 'b', {
      triggeredBy: ScrapeTrigger.SCHEDULED,
    });
    expect(refresh.refresh).toHaveBeenNthCalledWith(2, 'c', {
      triggeredBy: ScrapeTrigger.SCHEDULED,
    });
  });

  it('keeps going when one plan fails', async () => {
    prisma.scrapeRun.findMany.mockResolvedValue([]);
    refresh.refresh
      .mockRejectedValueOnce(new Error('portal down'))
      .mockResolvedValueOnce({});

    const service = serviceWith({});
    await expect(service.refreshStalePlans(NOW)).resolves.toBe(2);

    expect(refresh.refresh).toHaveBeenCalledTimes(3);
  });

  it('uses the most recent successful run for each plan', async () => {
    prisma.scrapeRun.findMany.mockResolvedValue([
      { planId: 'plan-a', startedAt: new Date(NOW.getTime() - HOUR) },
      { planId: 'plan-a', startedAt: new Date(NOW.getTime() - 48 * HOUR) },
      { planId: 'plan-b', startedAt: new Date(NOW.getTime() - HOUR) },
      { planId: 'plan-c', startedAt: new Date(NOW.getTime() - HOUR) },
    ]);

    const service = serviceWith({});
    await expect(service.refreshStalePlans(NOW)).resolves.toBe(0);
    expect(refresh.refresh).not.toHaveBeenCalled();
  });

  it('queries successful runs only', async () => {
    const service = serviceWith({});
    await service.refreshStalePlans(NOW);

    expect(prisma.scrapeRun.findMany).toHaveBeenCalledWith({
      where: {
        planId: { in: ['plan-a', 'plan-b', 'plan-c'] },
        status: ScrapeStatus.SUCCESS,
      },
      orderBy: { startedAt: 'desc' },
      select: { planId: true, startedAt: true },
    });
  });
});

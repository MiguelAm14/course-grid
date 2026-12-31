import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseOffering, ScrapeRunSummary } from '@course-grid/shared';
import { ScrapeTrigger } from '../generated/prisma/client.js';
import type { ScrapeRun } from '../generated/prisma/client.js';
import type { CatalogPersistenceService } from './catalog-persistence.service.js';
import { isCacheStale } from './cache-policy.js';
import type {
  HorariosScraperService,
  PortalPage,
} from './horarios-scraper.service.js';
import { ScrapeError } from './scrape-error.js';
import type { ScrapeRunService } from './scrape-run.service.js';
import { ScraperRefreshService } from './scraper-refresh.service.js';

function rawOffering(): CourseOffering {
  return {
    materia: 'Cálculo Diferencial',
    profesor: 'Juan Pérez',
    clave: 'MAT101',
    seccion: 'A',
    horarios: [
      {
        dia: 'Lunes',
        horaInicio: '09:00',
        horaFin: '10:30',
        salon: 'A-201',
      },
    ],
    creditos: null,
    ultimaActualizacion: '2026-11-06T00:00:00.000Z',
  };
}

const runRow = {
  id: 'run-1',
  planId: 'plan-1',
  status: 'SUCCESS',
  triggeredBy: 'MANUAL',
  startedAt: new Date('2026-11-06T10:00:00.000Z'),
  finishedAt: new Date('2026-11-06T10:01:00.000Z'),
  offeringsFound: 1,
  offeringsNew: 1,
  offeringsUpdated: 0,
  offeringsDeactivated: 0,
  errorMessage: null,
} as unknown as ScrapeRun;

const summary: ScrapeRunSummary = {
  runId: 'run-1',
  plan: 'a',
  status: 'SUCCESS',
  triggeredBy: 'MANUAL',
  startedAt: '2026-11-06T10:00:00.000Z',
  finishedAt: '2026-11-06T10:01:00.000Z',
  counts: {
    offeringsFound: 1,
    offeringsNew: 1,
    offeringsUpdated: 0,
    offeringsDeactivated: 0,
  },
  cached: false,
  errorCode: null,
  errorMessage: null,
};

describe('ScraperRefreshService', () => {
  const scraper = { fetchPage: vi.fn() };
  const runs = {
    ensurePlan: vi.fn(),
    latestSuccessAt: vi.fn(),
    latestSuccessfulRun: vi.fn(),
    recoverStaleRuns: vi.fn(),
    startRunForPlan: vi.fn(),
    finishSuccess: vi.fn(),
    finishFailure: vi.fn(),
    toSummary: vi.fn(),
  };
  const persistence = { persist: vi.fn(), upsertPlanNames: vi.fn() };
  const config = new ConfigService({
    SCRAPER_CACHE_TTL_HOURS: '24',
    SCRAPER_STALE_RUN_MINUTES: '15',
  });

  let service: ScraperRefreshService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    service = new ScraperRefreshService(
      scraper as unknown as HorariosScraperService,
      runs as unknown as ScrapeRunService,
      persistence as unknown as CatalogPersistenceService,
      config,
    );

    runs.ensurePlan.mockResolvedValue({ id: 'plan-1', code: 'a' });
    runs.latestSuccessAt.mockResolvedValue(null);
    runs.latestSuccessfulRun.mockResolvedValue(null);
    runs.recoverStaleRuns.mockResolvedValue(0);
    runs.startRunForPlan.mockResolvedValue('run-1');
    runs.finishSuccess.mockResolvedValue(runRow);
    runs.finishFailure.mockResolvedValue(runRow);
    runs.toSummary.mockReturnValue(summary);
    scraper.fetchPage.mockResolvedValue({
      offerings: [rawOffering()],
      plans: [{ code: 'a', name: 'INGENIERIA EN SEMICONDUCTORES' }],
    });
    persistence.upsertPlanNames.mockResolvedValue(undefined);
    persistence.persist.mockResolvedValue({
      offeringsFound: 1,
      offeringsNew: 1,
      offeringsUpdated: 0,
      offeringsDeactivated: 0,
    });
  });

  it('scrapes, persists and returns the run summary', async () => {
    const result = await service.refresh('a', {
      triggeredBy: ScrapeTrigger.MANUAL,
    });

    expect(result).toBe(summary);
    expect(scraper.fetchPage).toHaveBeenCalledWith('a');
    expect(persistence.persist).toHaveBeenCalledWith('a', [
      expect.objectContaining({
        clave: 'MAT101',
        profesor: 'Juan Pérez',
        seccion: 'A',
        sessions: [
          {
            weekday: 'MONDAY',
            startMin: 540,
            endMin: 630,
            classroom: 'A-201',
          },
        ],
      }),
    ]);
    expect(runs.finishSuccess).toHaveBeenCalledWith('run-1', {
      offeringsFound: 1,
      offeringsNew: 1,
      offeringsUpdated: 0,
      offeringsDeactivated: 0,
    });
    expect(runs.toSummary).toHaveBeenCalledWith(runRow, 'a', false);
  });

  it('returns the cached run when the TTL is still valid', async () => {
    runs.latestSuccessAt.mockResolvedValue(new Date());
    runs.latestSuccessfulRun.mockResolvedValue(runRow);
    runs.toSummary.mockReturnValue({ ...summary, cached: true });

    const result = await service.refresh('a', {
      triggeredBy: ScrapeTrigger.MANUAL,
    });

    expect(result.cached).toBe(true);
    expect(scraper.fetchPage).not.toHaveBeenCalled();
    expect(runs.startRunForPlan).not.toHaveBeenCalled();
    expect(runs.recoverStaleRuns).not.toHaveBeenCalled();
  });

  it('saves the career list read from the page', async () => {
    await service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL });

    expect(persistence.upsertPlanNames).toHaveBeenCalledWith([
      { code: 'a', name: 'INGENIERIA EN SEMICONDUCTORES' },
    ]);
  });

  it('saves the career list even when the plan has no groups', async () => {
    scraper.fetchPage.mockResolvedValue({
      offerings: [],
      plans: [{ code: '2', name: 'INGENIERIA INDUSTRIAL' }],
    });

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toMatchObject({ code: 'EMPTY_RESULT' });
    expect(persistence.upsertPlanNames).toHaveBeenCalledTimes(1);
  });

  it('fails the run with PORTAL_BLOCKED when the portal blocks', async () => {
    scraper.fetchPage.mockRejectedValue(
      new ScrapeError('PORTAL_BLOCKED', 'HTTP 403'),
    );

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toMatchObject({ code: 'PORTAL_BLOCKED' });
    expect(runs.finishFailure).toHaveBeenCalledWith(
      'run-1',
      'PORTAL_BLOCKED',
      'HTTP 403',
    );
  });

  it('scrapes again when force is true', async () => {
    runs.latestSuccessAt.mockResolvedValue(new Date());

    await service.refresh('a', {
      triggeredBy: ScrapeTrigger.MANUAL,
      force: true,
    });

    expect(scraper.fetchPage).toHaveBeenCalledTimes(1);
    expect(runs.startRunForPlan).toHaveBeenCalledTimes(1);
  });

  it('fails with EMPTY_RESULT when there are no valid offerings', async () => {
    scraper.fetchPage.mockResolvedValue({ offerings: [], plans: [] });

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toMatchObject({ code: 'EMPTY_RESULT' });

    expect(persistence.persist).not.toHaveBeenCalled();
    expect(runs.finishFailure).toHaveBeenCalledWith(
      'run-1',
      'EMPTY_RESULT',
      expect.stringContaining('ofertas'),
    );
  });

  it('classifies portal failures and marks the run as failed', async () => {
    scraper.fetchPage.mockRejectedValue(
      Object.assign(new Error('timeout'), {
        isAxiosError: true,
        code: 'ETIMEDOUT',
      }),
    );

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toBeInstanceOf(ScrapeError);

    expect(runs.finishFailure).toHaveBeenCalledWith(
      'run-1',
      'PORTAL_UNAVAILABLE',
      expect.any(String),
    );
  });

  it('recovers stale runs before starting a new one', async () => {
    runs.latestSuccessAt.mockResolvedValue(
      new Date(Date.now() - 48 * 3_600_000),
    );

    await service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL });

    expect(isCacheStale(new Date(Date.now() - 48 * 3_600_000), 24)).toBe(true);
    expect(runs.recoverStaleRuns).toHaveBeenCalledWith('plan-1', 15);
    expect(runs.startRunForPlan).toHaveBeenCalledWith(
      'plan-1',
      ScrapeTrigger.MANUAL,
    );
  });

  it('rejects a concurrent refresh for the same plan with ALREADY_RUNNING', async () => {
    let release!: (value: PortalPage) => void;
    scraper.fetchPage.mockImplementationOnce(
      () =>
        new Promise<PortalPage>((resolve) => {
          release = resolve;
        }),
    );

    const first = service.refresh('a', {
      triggeredBy: ScrapeTrigger.MANUAL,
    });

    await vi.waitFor(() =>
      expect(runs.startRunForPlan).toHaveBeenCalledTimes(1),
    );

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toMatchObject({ code: 'ALREADY_RUNNING' });

    release({ offerings: [rawOffering()], plans: [] });
    await expect(first).resolves.toBe(summary);
    expect(runs.startRunForPlan).toHaveBeenCalledTimes(1);
  });

  it('releases the lock after a failed refresh', async () => {
    scraper.fetchPage.mockRejectedValueOnce(
      Object.assign(new Error('timeout'), {
        isAxiosError: true,
        code: 'ETIMEDOUT',
      }),
    );

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).rejects.toBeInstanceOf(ScrapeError);

    await expect(
      service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL }),
    ).resolves.toBe(summary);

    expect(runs.startRunForPlan).toHaveBeenCalledTimes(2);
  });

  it('releases the lock after a successful refresh', async () => {
    await service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL });
    await service.refresh('a', { triggeredBy: ScrapeTrigger.MANUAL });

    expect(runs.startRunForPlan).toHaveBeenCalledTimes(2);
  });

  it('allows different plans to refresh concurrently', async () => {
    runs.ensurePlan.mockImplementation(async (code: string) => ({
      id: `plan-${code}`,
      code,
    }));

    let release!: (value: PortalPage) => void;
    scraper.fetchPage
      .mockImplementationOnce(
        () =>
          new Promise<PortalPage>((resolve) => {
            release = resolve;
          }),
      )
      .mockResolvedValueOnce({ offerings: [rawOffering()], plans: [] });

    const first = service.refresh('a', {
      triggeredBy: ScrapeTrigger.MANUAL,
    });

    await vi.waitFor(() =>
      expect(runs.startRunForPlan).toHaveBeenCalledWith(
        'plan-a',
        ScrapeTrigger.MANUAL,
      ),
    );

    const second = service.refresh('b', {
      triggeredBy: ScrapeTrigger.MANUAL,
    });
    await expect(second).resolves.toBe(summary);

    release({ offerings: [rawOffering()], plans: [] });
    await expect(first).resolves.toBe(summary);
  });
});

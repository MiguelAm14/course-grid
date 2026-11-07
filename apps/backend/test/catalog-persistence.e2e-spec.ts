import 'dotenv/config';

import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Weekday } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CatalogPersistenceService } from '../src/scraper/catalog-persistence.service.js';
import type { NormalizedOffering } from '../src/scraper/catalog-mapper.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function offeringA(): NormalizedOffering {
  return {
    clave: 'E2E-MAT',
    materia: 'Materia E2E',
    profesor: 'Profesor E2E',
    seccion: 'A',
    creditos: 4,
    sessions: [
      {
        weekday: Weekday.MONDAY,
        startMin: 540,
        endMin: 600,
        classroom: 'A-1',
      },
      {
        weekday: Weekday.WEDNESDAY,
        startMin: 540,
        endMin: 600,
        classroom: 'A-1',
      },
    ],
  };
}

function offeringB(): NormalizedOffering {
  return {
    clave: 'E2E-FIS',
    materia: 'Física E2E',
    profesor: 'Profesor Dos',
    seccion: 'B',
    creditos: null,
    sessions: [
      {
        weekday: Weekday.TUESDAY,
        startMin: 660,
        endMin: 720,
        classroom: 'LAB-1',
      },
    ],
  };
}

describeDb('CatalogPersistenceService (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let service: CatalogPersistenceService;

  async function planId(): Promise<string> {
    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });
    return plan.id;
  }

  async function cleanup(): Promise<void> {
    const plan = await prisma.academicPlan.findUnique({
      where: { code: planCode },
      select: { id: true },
    });
    if (!plan) {
      return;
    }

    const offerings = await prisma.courseOffering.findMany({
      where: { subject: { planId: plan.id } },
      select: { id: true },
    });
    const ids = offerings.map((item) => item.id);

    if (ids.length > 0) {
      await prisma.savedScheduleItem.deleteMany({
        where: { offeringId: { in: ids } },
      });
      await prisma.classSession.deleteMany({
        where: { offeringId: { in: ids } },
      });
      await prisma.courseOffering.deleteMany({ where: { id: { in: ids } } });
    }

    await prisma.subject.deleteMany({ where: { planId: plan.id } });
    await prisma.scrapeRun.deleteMany({ where: { planId: plan.id } });
    await prisma.academicPlan.delete({ where: { id: plan.id } });
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [PrismaService, CatalogPersistenceService],
    }).compile();

    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    service = moduleRef.get(CatalogPersistenceService);

    await cleanup();
  }, 30_000);

  afterAll(async () => {
    await cleanup();
    await moduleRef.close();
  }, 30_000);

  it('persists the catalog on the first run', async () => {
    const counts = await service.persist(planCode, [offeringA(), offeringB()]);

    expect(counts).toEqual({
      offeringsFound: 2,
      offeringsNew: 2,
      offeringsUpdated: 0,
      offeringsDeactivated: 0,
    });

    const stored = await prisma.courseOffering.findMany({
      where: { subject: { planId: await planId() } },
      include: {
        subject: { select: { code: true, credits: true } },
        professor: { select: { name: true } },
        sessions: true,
      },
    });

    expect(stored).toHaveLength(2);

    const math = stored.find((item) => item.subject.code === 'E2E-MAT');
    expect(math).toMatchObject({
      section: 'A',
      isActive: true,
      professor: { name: 'Profesor E2E' },
    });
    expect(math?.subject.credits).toBe(4);
    expect(
      math?.sessions.map((item) => item.startMin).sort((a, b) => a - b),
    ).toEqual([540, 540]);
    expect(math?.sessions.every((item) => item.endMin === 600)).toBe(true);
  }, 20_000);

  it('is idempotent across identical runs', async () => {
    const counts = await service.persist(planCode, [offeringA(), offeringB()]);

    expect(counts).toEqual({
      offeringsFound: 2,
      offeringsNew: 0,
      offeringsUpdated: 2,
      offeringsDeactivated: 0,
    });

    const id = await planId();
    expect(
      await prisma.courseOffering.count({
        where: { subject: { planId: id } },
      }),
    ).toBe(2);
    expect(
      await prisma.classSession.count({
        where: { offering: { subject: { planId: id } } },
      }),
    ).toBe(3);
    expect(await prisma.subject.count({ where: { planId: id } })).toBe(2);
    expect(
      await prisma.professor.count({
        where: { offerings: { some: { subject: { planId: id } } } },
      }),
    ).toBe(2);
  }, 20_000);

  it('deactivates offerings that disappear from the source', async () => {
    const counts = await service.persist(planCode, [offeringA()]);

    expect(counts).toMatchObject({
      offeringsFound: 1,
      offeringsNew: 0,
      offeringsUpdated: 1,
      offeringsDeactivated: 1,
    });

    const stored = await prisma.courseOffering.findMany({
      where: { subject: { planId: await planId() } },
      include: { subject: { select: { code: true } } },
    });

    expect(stored).toHaveLength(2);
    expect(
      stored.find((item) => item.subject.code === 'E2E-FIS')?.isActive,
    ).toBe(false);
    expect(
      stored.find((item) => item.subject.code === 'E2E-MAT')?.isActive,
    ).toBe(true);
  }, 20_000);

  it('reactivates an offering that comes back', async () => {
    const counts = await service.persist(planCode, [offeringA(), offeringB()]);

    expect(counts).toMatchObject({
      offeringsFound: 2,
      offeringsNew: 0,
      offeringsUpdated: 2,
      offeringsDeactivated: 0,
    });

    const stored = await prisma.courseOffering.findMany({
      where: { subject: { planId: await planId() } },
      include: { subject: { select: { code: true } } },
    });

    expect(
      stored.find((item) => item.subject.code === 'E2E-FIS')?.isActive,
    ).toBe(true);
  }, 20_000);

  it('rejects an empty scrape without touching the catalog', async () => {
    await expect(service.persist(planCode, [])).rejects.toMatchObject({
      code: 'EMPTY_RESULT',
    });

    const stored = await prisma.courseOffering.findMany({
      where: { subject: { planId: await planId() } },
      select: { isActive: true },
    });

    expect(stored).toHaveLength(2);
    expect(stored.every((item) => item.isActive)).toBe(true);
  }, 20_000);
});

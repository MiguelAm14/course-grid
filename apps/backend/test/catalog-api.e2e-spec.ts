import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CatalogModule } from '../src/catalog/catalog.module.js';
import {
  ScrapeStatus,
  ScrapeTrigger,
  Weekday,
} from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-cat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const professorName = `Profesor Catálogo ${planCode}`;
const lastSuccessAt = new Date('2026-11-01T10:00:00.000Z');

describeDb('Catalog API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  async function cleanup(): Promise<void> {
    const plan = await prisma.academicPlan.findUnique({
      where: { code: planCode },
      select: { id: true },
    });

    if (plan) {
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

    await prisma.professor.deleteMany({ where: { name: professorName } });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        CatalogModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    await cleanup();

    const plan = await prisma.academicPlan.create({
      data: { code: planCode, name: 'Plan E2E' },
      select: { id: true },
    });
    const subject = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'E2E-MAT',
        name: 'Cálculo E2E',
        credits: 4,
      },
      select: { id: true },
    });
    const professor = await prisma.professor.create({
      data: { name: professorName },
      select: { id: true },
    });

    const active = await prisma.courseOffering.create({
      data: {
        subjectId: subject.id,
        professorId: professor.id,
        section: 'A',
        isActive: true,
      },
      select: { id: true },
    });
    await prisma.classSession.createMany({
      data: [
        {
          offeringId: active.id,
          weekday: Weekday.WEDNESDAY,
          startMin: 540,
          endMin: 600,
          classroom: 'A-2',
        },
        {
          offeringId: active.id,
          weekday: Weekday.MONDAY,
          startMin: 540,
          endMin: 600,
          classroom: 'A-1',
        },
      ],
    });

    const inactive = await prisma.courseOffering.create({
      data: {
        subjectId: subject.id,
        professorId: professor.id,
        section: 'B',
        isActive: false,
      },
      select: { id: true },
    });
    await prisma.classSession.create({
      data: {
        offeringId: inactive.id,
        weekday: Weekday.TUESDAY,
        startMin: 660,
        endMin: 720,
        classroom: 'B-1',
      },
    });

    await prisma.scrapeRun.create({
      data: {
        planId: plan.id,
        status: ScrapeStatus.SUCCESS,
        triggeredBy: ScrapeTrigger.MANUAL,
        startedAt: lastSuccessAt,
        finishedAt: lastSuccessAt,
        offeringsFound: 2,
      },
    });
  }, 45_000);

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('lists plans with counts and the last refresh', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalog/plans')
      .expect(200);

    const plan = response.body.find(
      (item: { code: string }) => item.code === planCode,
    );

    expect(plan).toMatchObject({
      code: planCode,
      name: 'Plan E2E',
      subjects: 1,
      activeOfferings: 1,
      lastSuccessAt: lastSuccessAt.toISOString(),
    });
  });

  it('returns only active offerings with formatted sessions', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalog/offerings')
      .query({ plan: planCode })
      .expect(200);

    expect(response.body.plan).toBe(planCode);
    expect(response.body.generatedAt).toBe(lastSuccessAt.toISOString());
    expect(response.body.offerings).toHaveLength(1);
    expect(response.body.offerings[0]).toMatchObject({
      clave: 'E2E-MAT',
      materia: 'Cálculo E2E',
      creditos: 4,
      profesor: professorName,
      seccion: 'A',
      horarios: [
        {
          dia: 'Lunes',
          horaInicio: '09:00',
          horaFin: '10:00',
          salon: 'A-1',
        },
        {
          dia: 'Miércoles',
          horaInicio: '09:00',
          horaFin: '10:00',
          salon: 'A-2',
        },
      ],
    });
  });

  it('returns 404 for an unknown plan', async () => {
    await request(app.getHttpServer())
      .get('/api/catalog/offerings')
      .query({ plan: 'does-not-exist' })
      .expect(404);
  });

  it('returns 400 when the plan parameter is missing', async () => {
    await request(app.getHttpServer())
      .get('/api/catalog/offerings')
      .expect(400);
  });
});

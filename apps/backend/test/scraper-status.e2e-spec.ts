import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CatalogModule } from '../src/catalog/catalog.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { AspNetFormClient } from '../src/scraper/aspnet-form.client.js';
import { ScraperModule } from '../src/scraper/scraper.module.js';
import {
  buildPortalResultsHtml,
  createPortalClientDouble,
  type PortalClientDouble,
} from './fixtures/portal.fixture.js';
import {
  createTestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const planCode = `e2e-status-${suffix}`;
const clave = `STAT-${suffix}`;
const professorName = `Profesor Status ${suffix}`;
const adminEmail = `admin-${suffix}@example.com`;
const studentEmail = `student-${suffix}@example.com`;

const successHtml = buildPortalResultsHtml([
  {
    clave,
    seccion: 'A',
    materia: 'Materia Status',
    profesor: professorName,
    sessions: [
      { dia: 'Lunes', inicio: '09:00', fin: '10:00', salon: 'A-1' },
      { dia: 'Miércoles', inicio: '09:00', fin: '10:00', salon: 'A-2' },
    ],
  },
]);

describeDb('Scraper status API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let portal: PortalClientDouble;
  let adminToken: string;
  let studentToken: string;
  const emails: string[] = [adminEmail, studentEmail];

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
    portal = createPortalClientDouble(successHtml);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              SCRAPER_ADMIN_EMAILS: adminEmail,
              SCRAPER_CACHE_TTL_HOURS: '24',
              SCRAPER_STALE_RUN_MINUTES: '15',
              SCRAPER_RETRY_ATTEMPTS: '1',
            }),
          ],
        }),
        PrismaModule,
        ScraperModule,
        CatalogModule,
      ],
    })
      .overrideProvider(AspNetFormClient)
      .useValue(portal)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    await cleanup();

    const admin = await createTestUser(prisma, { email: adminEmail });
    const student = await createTestUser(prisma, { email: studentEmail });
    adminToken = signSessionToken(admin.id);
    studentToken = signSessionToken(student.id);
  }, 45_000);

  afterAll(async () => {
    await deleteTestUsers(prisma, emails);
    await cleanup();
    await app.close();
  }, 45_000);

  it('creates a successful run before the failure', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode })
      .expect(200);

    expect(response.body).toMatchObject({
      plan: planCode,
      status: 'SUCCESS',
      cached: false,
    });
  });

  it('marks the run as FAILED when the portal returns no offerings', async () => {
    portal.postForm.mockResolvedValueOnce({
      html: '<html></html>',
      cookies: new Map(),
    });

    await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode, force: true })
      .expect(502);

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });

    expect(await prisma.scrapeRun.count({ where: { planId: plan.id } })).toBe(
      2,
    );
  });

  it('exposes the failed run and the cache metadata in the status endpoint', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/scraper/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ plan: planCode })
      .expect(200);

    expect(response.body).toMatchObject({
      plan: planCode,
      isStale: false,
      cacheTtlHours: 24,
      lastRun: {
        status: 'FAILED',
        triggeredBy: 'MANUAL',
        cached: false,
        errorCode: 'EMPTY_RESULT',
      },
    });
    expect(response.body.lastSuccessAt).toEqual(expect.any(String));
    expect(response.body.nextRefreshAt).toEqual(expect.any(String));
    expect(response.body.lastRun.errorMessage).toEqual(expect.any(String));
  });

  it('keeps the previous catalog active after a failed run', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalog/offerings')
      .query({ plan: planCode })
      .expect(200);

    expect(response.body.offerings).toHaveLength(1);
    expect(response.body.offerings[0]).toMatchObject({
      clave,
      profesor: professorName,
      seccion: 'A',
    });

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });
    expect(
      await prisma.courseOffering.count({
        where: { subject: { planId: plan.id }, isActive: true },
      }),
    ).toBe(1);
  });

  it('protects the status endpoint and validates its plan parameter', async () => {
    await request(app.getHttpServer())
      .get('/api/scraper/status')
      .query({ plan: planCode })
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/scraper/status')
      .set('Authorization', `Bearer ${studentToken}`)
      .query({ plan: planCode })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/scraper/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ plan: 'does-not-exist' })
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/scraper/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});

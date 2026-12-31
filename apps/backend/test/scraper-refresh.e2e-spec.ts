import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PortalClient } from '../src/scraper/portal.client.js';
import { ScrapeError } from '../src/scraper/scrape-error.js';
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
const planCode = `e2e-refresh-${suffix}`;
const concurrentPlanCode = `e2e-refresh-concurrent-${suffix}`;
const keyPlanCode = `e2e-refresh-key-${suffix}`;
const listedPlanCode = `e2e-listed-${suffix}`;
const blockedPlanCode = `e2e-blocked-${suffix}`;
const keyClave = `REF-K-${suffix}`;
const keyProfessorName = `Profesor Refresh K ${suffix}`;
const refreshKey = `e2e-refresh-key-${'k'.repeat(32)}`;
const clave = `REF-${suffix}`;
const concurrentClave = `REF-C-${suffix}`;
const professorName = `Profesor Refresh ${suffix}`;
const concurrentProfessorName = `Profesor Refresh C ${suffix}`;
const adminEmail = `admin-${suffix}@example.com`;
const studentEmail = `student-${suffix}@example.com`;

function resultsFor(
  subjectCode: string,
  professor: string,
  materia: string,
): string {
  return buildPortalResultsHtml([
    {
      clave: subjectCode,
      seccion: 'A',
      materia,
      profesor: professor,
      sessions: [
        {
          dia: 'Lunes',
          inicio: '09:00',
          fin: '10:00',
          salon: 'A-1',
        },
        {
          dia: 'Miércoles',
          inicio: '09:00',
          fin: '10:00',
          salon: 'A-2',
        },
      ],
    },
  ]);
}

describeDb('Scraper refresh API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let portal: PortalClientDouble;
  let adminToken: string;
  let studentToken: string;
  const emails: string[] = [adminEmail, studentEmail];

  async function cleanupPlan(code: string, professor: string): Promise<void> {
    const plan = await prisma.academicPlan.findUnique({
      where: { code },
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

    await prisma.professor.deleteMany({ where: { name: professor } });
  }

  async function cleanup(): Promise<void> {
    await cleanupPlan(planCode, professorName);
    await cleanupPlan(concurrentPlanCode, concurrentProfessorName);
    await cleanupPlan(keyPlanCode, keyProfessorName);
    await cleanupPlan(listedPlanCode, '');
    await cleanupPlan(blockedPlanCode, '');
  }

  beforeAll(async () => {
    portal = createPortalClientDouble(
      resultsFor(clave, professorName, 'Materia Refresh'),
    );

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
              SCRAPER_REFRESH_KEY: refreshKey,
            }),
          ],
        }),
        PrismaModule,
        ScraperModule,
      ],
    })
      .overrideProvider(PortalClient)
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

  it('rejects a refresh without an admin token', async () => {
    await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .send({ ddlPlan: planCode })
      .expect(401);
  });

  it('rejects a refresh for a non-admin user', async () => {
    await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ ddlPlan: planCode })
      .expect(403);
  });

  it('persists the catalog on the first manual refresh', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode })
      .expect(200);

    expect(response.body).toMatchObject({
      plan: planCode,
      status: 'SUCCESS',
      triggeredBy: 'MANUAL',
      cached: false,
      counts: {
        offeringsFound: 1,
        offeringsNew: 1,
        offeringsUpdated: 0,
        offeringsDeactivated: 0,
      },
    });

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });
    const offerings = await prisma.courseOffering.findMany({
      where: { subject: { planId: plan.id } },
      include: { sessions: true, subject: true },
    });

    expect(offerings).toHaveLength(1);
    expect(offerings[0].isActive).toBe(true);
    expect(offerings[0].subject.code).toBe(clave);
    expect(offerings[0].sessions).toHaveLength(2);
    expect(offerings[0].sessions.map((item) => item.startMin)).toEqual([
      540, 540,
    ]);
  });

  it('returns the cached run within the TTL when force is false', async () => {
    const first = await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode })
      .expect(200);

    const second = await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode })
      .expect(200);

    expect(second.body.cached).toBe(true);
    expect(second.body.runId).toBe(first.body.runId);

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });
    expect(await prisma.scrapeRun.count({ where: { planId: plan.id } })).toBe(
      1,
    );
  });

  it('creates a new run when force is true', async () => {
    const forced = await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: planCode, force: true })
      .expect(200);

    expect(forced.body.cached).toBe(false);
    expect(forced.body.counts).toMatchObject({
      offeringsFound: 1,
      offeringsNew: 0,
      offeringsUpdated: 1,
      offeringsDeactivated: 0,
    });

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: planCode },
      select: { id: true },
    });
    expect(await prisma.scrapeRun.count({ where: { planId: plan.id } })).toBe(
      2,
    );
  });

  it('rejects a refresh without ddlPlan', async () => {
    await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ force: true })
      .expect(400);
  });

  it('returns 409 when the same plan is already refreshing', async () => {
    const concurrentHtml = resultsFor(
      concurrentClave,
      concurrentProfessorName,
      'Materia Concurrente',
    );

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    let postStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      postStarted = resolve;
    });

    portal.getHtml.mockImplementationOnce(async () => {
      postStarted();
      await gate;
      return concurrentHtml;
    });

    const callsBefore = portal.getHtml.mock.calls.length;

    const first = request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: concurrentPlanCode, force: true })
      .then((response) => response);

    await started;

    await request(app.getHttpServer())
      .post('/api/scraper/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ddlPlan: concurrentPlanCode, force: true })
      .expect(409);

    release();
    const firstResponse = await first;
    expect(firstResponse.status).toBe(200);

    expect(portal.getHtml.mock.calls.length).toBe(callsBefore + 1);

    const plan = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: concurrentPlanCode },
      select: { id: true },
    });
    expect(await prisma.scrapeRun.count({ where: { planId: plan.id } })).toBe(
      1,
    );
  }, 20_000);

  describe('with the refresh key', () => {
    const keyHtml = () =>
      resultsFor(keyClave, keyProfessorName, 'Materia Llave');

    it('refreshes without a session and records a scheduled run', async () => {
      portal.getHtml.mockImplementationOnce(async () => keyHtml());

      const response = await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', refreshKey)
        .send({ ddlPlan: keyPlanCode })
        .expect(200);

      expect(response.body).toMatchObject({
        plan: keyPlanCode,
        status: 'SUCCESS',
        triggeredBy: 'SCHEDULED',
        cached: false,
      });
    });

    it('records a forced refresh as manual', async () => {
      portal.getHtml.mockImplementationOnce(async () => keyHtml());

      const response = await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', refreshKey)
        .send({ ddlPlan: keyPlanCode, force: true })
        .expect(200);

      expect(response.body).toMatchObject({
        triggeredBy: 'MANUAL',
        cached: false,
      });
    });

    it('rejects a wrong key without a session', async () => {
      await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', `wrong-${refreshKey}`)
        .send({ ddlPlan: keyPlanCode })
        .expect(401);
    });

    it('does not open the status endpoint', async () => {
      await request(app.getHttpServer())
        .get('/api/scraper/status')
        .query({ plan: keyPlanCode })
        .set('X-Refresh-Key', refreshKey)
        .expect(401);
    });
  });

  describe('careers and blocks (spec 010)', () => {
    it('saves the careers listed by the page and renames them later', async () => {
      const page = (name: string) =>
        resultsFor(keyClave, keyProfessorName, 'Materia Llave') +
        `<select id="plan"><option value="${listedPlanCode}">${name}</option></select>`;

      portal.getHtml.mockImplementationOnce(async () => page('CARRERA UNO'));
      await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', refreshKey)
        .send({ ddlPlan: keyPlanCode, force: true })
        .expect(200);

      expect(
        await prisma.academicPlan.findUniqueOrThrow({
          where: { code: listedPlanCode },
        }),
      ).toMatchObject({ name: 'CARRERA UNO' });
      expect(
        await prisma.courseOffering.count({
          where: { subject: { plan: { code: listedPlanCode } } },
        }),
      ).toBe(0);

      portal.getHtml.mockImplementationOnce(async () => page('CARRERA DOS'));
      await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', refreshKey)
        .send({ ddlPlan: keyPlanCode, force: true })
        .expect(200);

      expect(
        await prisma.academicPlan.count({ where: { code: listedPlanCode } }),
      ).toBe(1);
      expect(
        (
          await prisma.academicPlan.findUniqueOrThrow({
            where: { code: listedPlanCode },
          })
        ).name,
      ).toBe('CARRERA DOS');
    });

    it('answers 503 and records PORTAL_BLOCKED when the portal blocks', async () => {
      portal.getHtml.mockRejectedValueOnce(
        new ScrapeError('PORTAL_BLOCKED', 'HTTP 403'),
      );

      await request(app.getHttpServer())
        .post('/api/scraper/refresh')
        .set('X-Refresh-Key', refreshKey)
        .send({ ddlPlan: blockedPlanCode })
        .expect(503);

      const status = await request(app.getHttpServer())
        .get('/api/scraper/status')
        .query({ plan: blockedPlanCode })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(status.body.lastRun).toMatchObject({
        status: 'FAILED',
        errorCode: 'PORTAL_BLOCKED',
      });
    });
  });
});

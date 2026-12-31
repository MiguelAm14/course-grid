import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountModule } from '../src/account/account.module.js';
import { AuthModule } from '../src/auth/auth.module.js';
import type { User } from '../src/generated/prisma/client.js';
import { PreferencesModule } from '../src/preferences/preferences.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ProgressModule } from '../src/progress/progress.module.js';
import { SavedSchedulesModule } from '../src/saved-schedules/saved-schedules.module.js';
import { SchedulesModule } from '../src/schedules/schedules.module.js';
import {
  authCookie,
  createTestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
// Career codes are at most 10 characters.
const short = Math.random().toString(36).slice(2, 6);
const codeX = `e2ex-${short}`;
const codeY = `e2ey-${short}`;
const professorName = `Profesor career ${suffix}`;

interface CareerFixture {
  planId: string;
  subjectId: string;
  offeringId: string;
}

describeDb('Student data per career (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let x: CareerFixture;
  let y: CareerFixture;
  let professorId: string;
  let student: User;
  const emails: string[] = [];

  function as(user: User) {
    const cookie = authCookie(signSessionToken(user.id, user.tokenVersion));
    const server = app.getHttpServer();

    return {
      get: (url: string) => request(server).get(url).set('Cookie', cookie),
      put: (url: string) => request(server).put(url).set('Cookie', cookie),
      post: (url: string) => request(server).post(url).set('Cookie', cookie),
    };
  }

  async function createCareer(code: string, clave: string) {
    const plan = await prisma.academicPlan.create({
      data: { code, name: `CARRERA ${code}` },
    });
    const subject = await prisma.subject.create({
      data: { planId: plan.id, code: clave, name: `Materia ${clave}` },
    });
    const offering = await prisma.courseOffering.create({
      data: { subjectId: subject.id, professorId, section: 'A' },
    });
    await prisma.classSession.create({
      data: {
        offeringId: offering.id,
        weekday: 'MONDAY',
        startMin: 540,
        endMin: 600,
        classroom: 'A-1',
      },
    });

    return {
      planId: plan.id,
      subjectId: subject.id,
      offeringId: offering.id,
    };
  }

  async function cleanup(): Promise<void> {
    await deleteTestUsers(prisma, emails);

    for (const code of [codeX, codeY]) {
      const plan = await prisma.academicPlan.findUnique({ where: { code } });

      if (plan) {
        const offerings = await prisma.courseOffering.findMany({
          where: { subject: { planId: plan.id } },
          select: { id: true },
        });
        const ids = offerings.map((item) => item.id);
        await prisma.classSession.deleteMany({
          where: { offeringId: { in: ids } },
        });
        await prisma.courseOffering.deleteMany({ where: { id: { in: ids } } });
        await prisma.subject.deleteMany({ where: { planId: plan.id } });
        await prisma.academicPlan.delete({ where: { id: plan.id } });
      }
    }

    await prisma.professor.deleteMany({ where: { name: professorName } });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
        AccountModule,
        ProgressModule,
        PreferencesModule,
        SchedulesModule,
        SavedSchedulesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();
    prisma = app.get(PrismaService);

    await cleanup();

    const professor = await prisma.professor.create({
      data: { name: professorName },
    });
    professorId = professor.id;
    x = await createCareer(codeX, 'XCS101');
    y = await createCareer(codeY, 'YCS101');

    const email = `career-${suffix}@example.com`;
    emails.push(email);
    student = await createTestUser(prisma, { email });
  }, 45_000);

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('has no career until it picks one, and student data asks for it', async () => {
    const me = await as(student).get('/api/auth/me').expect(200);
    expect(me.body.user.plan).toBeNull();

    await as(student).get('/api/progress/subjects').expect(409);
    await as(student).get('/api/preferences').expect(409);
    await as(student).get('/api/saved-schedules').expect(409);
    await as(student).post('/api/schedules/generate').send({}).expect(409);
  });

  it('picks a career and rejects an unknown one', async () => {
    await as(student)
      .put('/api/account/plan')
      .send({ plan: 'nope' })
      .expect(404);
    await as(student).put('/api/account/plan').send({ plan: '' }).expect(400);
    await as(student).put('/api/account/plan').send({}).expect(400);

    const picked = await as(student)
      .put('/api/account/plan')
      .send({ plan: codeX })
      .expect(200);
    expect(picked.body).toEqual({ plan: codeX });

    // Idempotent, and the session shows it.
    await as(student)
      .put('/api/account/plan')
      .send({ plan: codeX })
      .expect(200);
    const me = await as(student).get('/api/auth/me').expect(200);
    expect(me.body.user.plan).toBe(codeX);
  });

  it('requires a session to change the career', async () => {
    await request(app.getHttpServer())
      .put('/api/account/plan')
      .send({ plan: codeX })
      .expect(401);
  });

  it('keeps each career apart and loses nothing when switching back and forth', async () => {
    // Career X: approve, select, exclude, save.
    await as(student)
      .put('/api/account/plan')
      .send({ plan: codeX })
      .expect(200);
    await as(student)
      .put(`/api/progress/subjects/${x.subjectId}/approval`)
      .send({ approved: true })
      .expect(200);
    await as(student)
      .put(`/api/preferences/subjects/${x.subjectId}`)
      .expect(200);
    await as(student)
      .put(`/api/preferences/subjects/${x.subjectId}/exclusions/${professorId}`)
      .expect(200);
    const saved = await as(student)
      .post('/api/saved-schedules')
      .send({ name: 'Horario X', offeringIds: [x.offeringId] })
      .expect(201);
    await as(student)
      .put('/api/preferences/hours')
      .send({ desde: '07:00', hasta: '15:00' })
      .expect(200);

    const snapshotX = {
      progress: (await as(student).get('/api/progress/subjects').expect(200))
        .body,
      preferences: (await as(student).get('/api/preferences').expect(200)).body,
      saved: (await as(student).get('/api/saved-schedules').expect(200)).body,
    };
    expect(snapshotX.saved).toHaveLength(1);

    // Switch to Y: nothing of X shows, and X's rows cannot be touched.
    await as(student)
      .put('/api/account/plan')
      .send({ plan: codeY })
      .expect(200);

    const progressY = await as(student)
      .get('/api/progress/subjects')
      .expect(200);
    expect(progressY.body.plan).toBe(codeY);
    expect(
      progressY.body.subjects.map((item: { clave: string }) => item.clave),
    ).toEqual(['YCS101']);
    expect(progressY.body.subjects[0].subjectId).toBe(y.subjectId);
    expect(progressY.body.subjects[0].approved).toBe(false);

    const prefsY = await as(student).get('/api/preferences').expect(200);
    expect(prefsY.body.selectedSubjects).toEqual([]);
    expect(prefsY.body.exclusions).toEqual([]);
    // The hour range belongs to the account (FR-018).
    expect(prefsY.body.hours).toEqual(snapshotX.preferences.hours);

    expect(
      (await as(student).get('/api/saved-schedules').expect(200)).body,
    ).toEqual([]);

    await as(student)
      .put(`/api/progress/subjects/${x.subjectId}/approval`)
      .send({ approved: false })
      .expect(404);
    await as(student)
      .put(`/api/preferences/subjects/${x.subjectId}`)
      .expect(404);
    await as(student)
      .put(`/api/preferences/subjects/${x.subjectId}/exclusions/${professorId}`)
      .expect(404);
    await as(student)
      .post('/api/saved-schedules')
      .send({ name: 'Cruzado', offeringIds: [x.offeringId] })
      .expect(404);

    // Generating under Y with nothing selected there.
    await as(student).post('/api/schedules/generate').send({}).expect(400);

    // Back to X: every piece is exactly as it was (SC-005).
    await as(student)
      .put('/api/account/plan')
      .send({ plan: codeX })
      .expect(200);
    expect(
      (await as(student).get('/api/progress/subjects').expect(200)).body,
    ).toEqual(snapshotX.progress);
    expect(
      (await as(student).get('/api/preferences').expect(200)).body,
    ).toEqual(snapshotX.preferences);
    expect(
      (await as(student).get('/api/saved-schedules').expect(200)).body,
    ).toEqual(snapshotX.saved);
    expect(saved.body.id).toBe(snapshotX.saved[0].id);

    const generated = await as(student)
      .post('/api/schedules/generate')
      .send({})
      .expect(200);
    expect(generated.body.total).toBe(0);
  });
});

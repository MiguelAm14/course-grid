import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { CatalogModule } from '../src/catalog/catalog.module.js';
import type {
  AcademicPlan,
  Professor,
  Subject,
  User,
} from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PreferencesModule } from '../src/preferences/preferences.module.js';
import {
  authCookie,
  createTestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-pre-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describeDb('Preferences API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plan: AcademicPlan;
  let subjectA: Subject;
  let subjectB: Subject;
  let professorA: Professor;
  let professorB: Professor;
  let userA: User;
  let userB: User;
  const emails: string[] = [];
  const professorNames: string[] = [];

  async function cleanup(): Promise<void> {
    const existing = await prisma.academicPlan.findUnique({
      where: { code: planCode },
      select: { id: true },
    });

    if (existing) {
      const subjects = await prisma.subject.findMany({
        where: { planId: existing.id },
        select: { id: true },
      });
      const subjectIds = subjects.map((subject) => subject.id);

      if (subjectIds.length > 0) {
        await prisma.courseOffering.deleteMany({
          where: { subjectId: { in: subjectIds } },
        });
      }

      await prisma.subject.deleteMany({ where: { planId: existing.id } });
      await prisma.academicPlan.delete({ where: { id: existing.id } });
    }

    await prisma.professor.deleteMany({
      where: { name: { in: professorNames } },
    });
    await deleteTestUsers(prisma, emails);
  }

  function sessionCookie(user: User): string {
    return authCookie(signSessionToken(user.id, user.tokenVersion));
  }

  function getPreferences(user: User) {
    return request(app.getHttpServer())
      .get('/api/preferences')
      .set('Cookie', sessionCookie(user));
  }

  function addSelection(user: User, subjectId: string) {
    return request(app.getHttpServer())
      .put(`/api/preferences/subjects/${subjectId}`)
      .set('Cookie', sessionCookie(user));
  }

  function removeSelection(user: User, subjectId: string) {
    return request(app.getHttpServer())
      .delete(`/api/preferences/subjects/${subjectId}`)
      .set('Cookie', sessionCookie(user));
  }

  function addExclusion(user: User, subjectId: string, professorId: string) {
    return request(app.getHttpServer())
      .put(`/api/preferences/subjects/${subjectId}/exclusions/${professorId}`)
      .set('Cookie', sessionCookie(user));
  }

  function removeExclusion(user: User, subjectId: string, professorId: string) {
    return request(app.getHttpServer())
      .delete(
        `/api/preferences/subjects/${subjectId}/exclusions/${professorId}`,
      )
      .set('Cookie', sessionCookie(user));
  }

  function updateShift(user: User, shift: unknown) {
    return request(app.getHttpServer())
      .put('/api/preferences/shift')
      .set('Cookie', sessionCookie(user))
      .send({ shift });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
        CatalogModule,
        PreferencesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);

    await cleanup();

    plan = await prisma.academicPlan.create({
      data: { code: planCode, name: 'Plan E2E Preferencias' },
    });
    subjectA = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'MAT101',
        name: 'Cálculo',
        credits: 4,
      },
    });
    subjectB = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'FIS201',
        name: 'Física',
        credits: null,
      },
    });

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ana = await prisma.professor.create({
      data: { name: `Ana E2E ${suffix}` },
    });
    const beto = await prisma.professor.create({
      data: { name: `Beto E2E ${suffix}` },
    });
    professorA = ana;
    professorB = beto;
    professorNames.push(ana.name, beto.name);

    await prisma.courseOffering.createMany({
      data: [
        { subjectId: subjectA.id, professorId: ana.id, section: 'A' },
        { subjectId: subjectA.id, professorId: beto.id, section: 'B' },
        { subjectId: subjectB.id, professorId: ana.id, section: 'A' },
      ],
    });

    // A subject whose only group is gone must not be offered in the search.
    const notOffered = await prisma.subject.create({
      data: { planId: plan.id, code: 'QUI301', name: 'Química', credits: 5 },
    });
    await prisma.courseOffering.create({
      data: {
        subjectId: notOffered.id,
        professorId: beto.id,
        section: 'A',
        isActive: false,
      },
    });

    userA = await createTestUser(prisma, {
      email: `preferences-a-${suffix}@example.com`,
    });
    userB = await createTestUser(prisma, {
      email: `preferences-b-${suffix}@example.com`,
    });
    emails.push(userA.email, userB.email);
  }, 45_000);

  beforeEach(async () => {
    await prisma.subjectSelection.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    await prisma.professorExclusion.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    await prisma.user.updateMany({
      where: { id: { in: [userA.id, userB.id] } },
      data: { earliestStartMin: null, latestEndMin: null },
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/api/preferences').expect(401);

    await request(app.getHttpServer())
      .put(`/api/preferences/subjects/${subjectA.id}`)
      .expect(401);

    await request(app.getHttpServer())
      .delete(`/api/preferences/subjects/${subjectA.id}`)
      .expect(401);

    await request(app.getHttpServer())
      .put(
        `/api/preferences/subjects/${subjectA.id}/exclusions/${professorA.id}`,
      )
      .expect(401);

    await request(app.getHttpServer())
      .delete(
        `/api/preferences/subjects/${subjectA.id}/exclusions/${professorA.id}`,
      )
      .expect(401);

    await request(app.getHttpServer())
      .put('/api/preferences/shift')
      .send({ shift: 'MORNING' })
      .expect(401);

    await request(app.getHttpServer())
      .put('/api/preferences/hours')
      .send({ desde: '07:00', hasta: null })
      .expect(401);
  });

  it('returns an empty configuration for a new user', async () => {
    const response = await getPreferences(userA).expect(200);

    expect(response.body).toEqual({
      selectedSubjects: [],
      exclusions: [],
      hours: { desde: null, hasta: null },
      shift: 'ANY',
    });
  });

  it('adds a subject and stays idempotent when repeated', async () => {
    const first = await addSelection(userA, subjectA.id).expect(200);
    expect(first.body).toEqual({ subjectId: subjectA.id });

    await addSelection(userA, subjectA.id).expect(200);

    const rows = await prisma.subjectSelection.findMany({
      where: { userId: userA.id, subjectId: subjectA.id },
    });
    expect(rows).toHaveLength(1);

    const response = await getPreferences(userA).expect(200);
    expect(response.body.selectedSubjects).toEqual([
      {
        subjectId: subjectA.id,
        clave: 'MAT101',
        materia: 'Cálculo',
        creditos: 4,
      },
    ]);
  });

  it('removes a subject and stays idempotent when repeated', async () => {
    await addSelection(userA, subjectA.id).expect(200);

    await removeSelection(userA, subjectA.id).expect(204);
    await removeSelection(userA, subjectA.id).expect(204);

    const count = await prisma.subjectSelection.count({
      where: { userId: userA.id, subjectId: subjectA.id },
    });
    expect(count).toBe(0);

    const response = await getPreferences(userA).expect(200);
    expect(response.body.selectedSubjects).toEqual([]);
  });

  it('isolates carts between users', async () => {
    await addSelection(userA, subjectA.id).expect(200);

    const userBView = await getPreferences(userB).expect(200);
    expect(userBView.body.selectedSubjects).toEqual([]);

    await removeSelection(userB, subjectA.id).expect(204);

    const userARow = await prisma.subjectSelection.findUnique({
      where: {
        userId_subjectId: { userId: userA.id, subjectId: subjectA.id },
      },
    });
    expect(userARow).not.toBeNull();

    await addSelection(userB, subjectA.id).expect(200);

    const userACount = await prisma.subjectSelection.count({
      where: { userId: userA.id, subjectId: subjectA.id },
    });
    const userBCount = await prisma.subjectSelection.count({
      where: { userId: userB.id, subjectId: subjectA.id },
    });
    expect(userACount).toBe(1);
    expect(userBCount).toBe(1);
  });

  it('excludes a professor and stays idempotent when repeated', async () => {
    await addSelection(userA, subjectA.id).expect(200);

    const first = await addExclusion(userA, subjectA.id, professorA.id).expect(
      200,
    );
    expect(first.body).toEqual({
      subjectId: subjectA.id,
      professorId: professorA.id,
    });

    await addExclusion(userA, subjectA.id, professorA.id).expect(200);
    await addExclusion(userA, subjectA.id, professorB.id).expect(200);

    const rows = await prisma.professorExclusion.findMany({
      where: {
        userId: userA.id,
        subjectId: subjectA.id,
        professorId: professorA.id,
      },
    });
    expect(rows).toHaveLength(1);

    const response = await getPreferences(userA).expect(200);
    expect(response.body.exclusions).toEqual([
      {
        subjectId: subjectA.id,
        profesores: [
          { professorId: professorA.id, nombre: professorA.name },
          { professorId: professorB.id, nombre: professorB.name },
        ],
      },
    ]);
  });

  it('reenables a professor and stays idempotent when repeated', async () => {
    await addSelection(userA, subjectA.id).expect(200);
    await addExclusion(userA, subjectA.id, professorA.id).expect(200);

    await removeExclusion(userA, subjectA.id, professorA.id).expect(204);
    await removeExclusion(userA, subjectA.id, professorA.id).expect(204);

    const count = await prisma.professorExclusion.count({
      where: {
        userId: userA.id,
        subjectId: subjectA.id,
        professorId: professorA.id,
      },
    });
    expect(count).toBe(0);

    const response = await getPreferences(userA).expect(200);
    expect(response.body.exclusions).toEqual([]);
  });

  it('isolates exclusions between users', async () => {
    await addSelection(userA, subjectA.id).expect(200);
    await addExclusion(userA, subjectA.id, professorA.id).expect(200);

    const userBView = await getPreferences(userB).expect(200);
    expect(userBView.body.exclusions).toEqual([]);

    await removeExclusion(userB, subjectA.id, professorA.id).expect(204);

    const userARow = await prisma.professorExclusion.findUnique({
      where: {
        userId_subjectId_professorId: {
          userId: userA.id,
          subjectId: subjectA.id,
          professorId: professorA.id,
        },
      },
    });
    expect(userARow).not.toBeNull();

    await addExclusion(userB, subjectA.id, professorA.id).expect(200);

    const userACount = await prisma.professorExclusion.count({
      where: {
        userId: userA.id,
        subjectId: subjectA.id,
        professorId: professorA.id,
      },
    });
    const userBCount = await prisma.professorExclusion.count({
      where: {
        userId: userB.id,
        subjectId: subjectA.id,
        professorId: professorA.id,
      },
    });
    expect(userACount).toBe(1);
    expect(userBCount).toBe(1);
  });

  it('returns 404 for an unknown professor in an exclusion', async () => {
    await addSelection(userA, subjectA.id).expect(200);

    const response = await addExclusion(
      userA,
      subjectA.id,
      randomUUID(),
    ).expect(404);
    expect(response.body.statusCode).toBe(404);

    const count = await prisma.professorExclusion.count({
      where: { userId: userA.id },
    });
    expect(count).toBe(0);
  });

  it('returns 404 for an unknown subject', async () => {
    const response = await addSelection(userA, randomUUID()).expect(404);
    expect(response.body.statusCode).toBe(404);

    const count = await prisma.subjectSelection.count({
      where: { userId: userA.id },
    });
    expect(count).toBe(0);
  });

  it('rejects a malformed subject id', async () => {
    await request(app.getHttpServer())
      .put('/api/preferences/subjects/not-a-uuid')
      .set('Cookie', sessionCookie(userA))
      .expect(400);
  });

  it('returns ANY by default and persists shift changes', async () => {
    const initial = await getPreferences(userA).expect(200);
    expect(initial.body.shift).toBe('ANY');

    const morning = await updateShift(userA, 'MORNING').expect(200);
    expect(morning.body).toEqual({ shift: 'MORNING' });

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userA.id },
      select: { earliestStartMin: true, latestEndMin: true },
    });
    expect(stored).toEqual({ earliestStartMin: null, latestEndMin: 900 });

    await updateShift(userA, 'AFTERNOON').expect(200);

    const updated = await getPreferences(userA).expect(200);
    expect(updated.body.shift).toBe('AFTERNOON');
  });

  function updateHours(user: User, body: unknown) {
    return request(app.getHttpServer())
      .put('/api/preferences/hours')
      .set('Cookie', sessionCookie(user))
      .send(body as object);
  }

  it('stores the hour range and returns it in the preferences', async () => {
    const saved = await updateHours(userA, {
      desde: '07:00',
      hasta: '14:30',
    }).expect(200);
    expect(saved.body).toEqual({ desde: '07:00', hasta: '14:30' });

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userA.id },
      select: { earliestStartMin: true, latestEndMin: true },
    });
    expect(stored).toEqual({ earliestStartMin: 420, latestEndMin: 870 });

    const view = await getPreferences(userA).expect(200);
    expect(view.body.hours).toEqual({ desde: '07:00', hasta: '14:30' });
    expect(view.body.shift).toBe('ANY');

    await updateHours(userA, { desde: null, hasta: null }).expect(200);
    const cleared = await getPreferences(userA).expect(200);
    expect(cleared.body.hours).toEqual({ desde: null, hasta: null });
  });

  it('rejects an invalid hour range without changing it', async () => {
    await updateHours(userA, { desde: '15:00', hasta: '14:00' }).expect(400);
    await updateHours(userA, { desde: '07:15', hasta: null }).expect(400);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userA.id },
      select: { earliestStartMin: true, latestEndMin: true },
    });
    expect(stored).toEqual({ earliestStartMin: null, latestEndMin: null });
  });

  it('isolates the hour range between users', async () => {
    await updateHours(userA, { desde: '08:00', hasta: null }).expect(200);

    const userBView = await getPreferences(userB).expect(200);
    expect(userBView.body.hours).toEqual({ desde: null, hasta: null });
  });

  it('rejects an invalid shift', async () => {
    await updateShift(userA, 'NIGHT').expect(400);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userA.id },
      select: { earliestStartMin: true, latestEndMin: true },
    });
    expect(stored).toEqual({ earliestStartMin: null, latestEndMin: null });
  });

  it('isolates the shift between users', async () => {
    await updateShift(userA, 'MORNING').expect(200);

    const userBView = await getPreferences(userB).expect(200);
    expect(userBView.body.shift).toBe('ANY');

    await updateShift(userB, 'AFTERNOON').expect(200);

    const userAView = await getPreferences(userA).expect(200);
    expect(userAView.body.shift).toBe('MORNING');

    const updatedUserBView = await getPreferences(userB).expect(200);
    expect(updatedUserBView.body.shift).toBe('AFTERNOON');
  });

  it('searches the offered subjects by plan and query with their professors', async () => {
    const all = await request(app.getHttpServer())
      .get('/api/catalog/subjects')
      .query({ plan: planCode })
      .expect(200);

    expect(all.body.plan).toBe(planCode);
    expect(all.body.query).toBe('');
    expect(
      all.body.subjects.map((subject: { clave: string }) => subject.clave),
    ).toEqual(['FIS201', 'MAT101']);

    const calculo = all.body.subjects.find(
      (subject: { clave: string }) => subject.clave === 'MAT101',
    );
    expect(calculo.materia).toBe('Cálculo');
    expect(calculo.creditos).toBe(4);
    expect(
      calculo.profesores.map(
        (professor: { nombre: string }) => professor.nombre,
      ),
    ).toEqual(professorNames.slice().sort((a, b) => a.localeCompare(b)));

    const filtered = await request(app.getHttpServer())
      .get('/api/catalog/subjects')
      .query({ plan: planCode, q: 'fis' })
      .expect(200);

    expect(
      filtered.body.subjects.map((subject: { clave: string }) => subject.clave),
    ).toEqual(['FIS201']);
  });

  it('requires the plan parameter for search', async () => {
    await request(app.getHttpServer()).get('/api/catalog/subjects').expect(400);
  });
});

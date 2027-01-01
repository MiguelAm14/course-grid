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
import type {
  AcademicPlan,
  Subject,
  User,
} from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SavedSchedulesModule } from '../src/saved-schedules/saved-schedules.module.js';
import {
  authCookie,
  createTestUser,
  type TestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-sav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describeDb('Saved schedules API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plan: AcademicPlan;
  let subjectA: Subject;
  let subjectB: Subject;
  let offeringA: string;
  let offeringB: string;
  let userA: TestUser;
  let userB: TestUser;
  const emails: string[] = [];
  const professorNames: string[] = [];

  async function cleanup(): Promise<void> {
    await deleteTestUsers(prisma, emails);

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
  }

  function sessionCookie(user: User): string {
    return authCookie(signSessionToken(user.id, user.tokenVersion));
  }

  function save(user: User, name: string, offeringIds: string[]) {
    return request(app.getHttpServer())
      .post('/api/saved-schedules')
      .set('Cookie', sessionCookie(user))
      .send({ name, offeringIds });
  }

  function list(user: User) {
    return request(app.getHttpServer())
      .get('/api/saved-schedules')
      .set('Cookie', sessionCookie(user));
  }

  function rename(user: User, id: string, body: unknown) {
    return request(app.getHttpServer())
      .patch(`/api/saved-schedules/${id}`)
      .set('Cookie', sessionCookie(user))
      .send(body as object);
  }

  function remove(user: User, id: string) {
    return request(app.getHttpServer())
      .delete(`/api/saved-schedules/${id}`)
      .set('Cookie', sessionCookie(user));
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
        SavedSchedulesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);

    await cleanup();

    plan = await prisma.academicPlan.create({
      data: { code: planCode, name: 'Plan E2E Guardados' },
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
    professorNames.push(ana.name, beto.name);

    const createdA = await prisma.courseOffering.create({
      data: { subjectId: subjectA.id, professorId: ana.id, section: 'A' },
    });
    const createdB = await prisma.courseOffering.create({
      data: { subjectId: subjectB.id, professorId: beto.id, section: 'B' },
    });
    offeringA = createdA.id;
    offeringB = createdB.id;

    await prisma.classSession.createMany({
      data: [
        {
          offeringId: offeringA,
          weekday: 'MONDAY',
          startMin: 540,
          endMin: 600,
          classroom: 'A-1',
        },
        {
          offeringId: offeringB,
          weekday: 'TUESDAY',
          startMin: 600,
          endMin: 660,
          classroom: 'B-1',
        },
      ],
    });

    userA = await createTestUser(prisma, {
      email: `saved-a-${suffix}@example.com`,
      planId: plan.id,
    });
    userB = await createTestUser(prisma, {
      email: `saved-b-${suffix}@example.com`,
      planId: plan.id,
    });
    emails.push(userA.email, userB.email);
  }, 45_000);

  beforeEach(async () => {
    await prisma.savedSchedule.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('requires a session', async () => {
    await request(app.getHttpServer())
      .post('/api/saved-schedules')
      .send({ name: 'Opción', offeringIds: [offeringA] })
      .expect(401);

    await request(app.getHttpServer()).get('/api/saved-schedules').expect(401);

    await request(app.getHttpServer())
      .delete(`/api/saved-schedules/${randomUUID()}`)
      .expect(401);

    await request(app.getHttpServer())
      .patch(`/api/saved-schedules/${randomUUID()}`)
      .send({ name: 'Nuevo' })
      .expect(401);
  });

  it('saves a combination and reconstructs its sections', async () => {
    const response = await save(userA, 'Opción A', [
      offeringA,
      offeringB,
    ]).expect(201);

    expect(response.body.name).toBe('Opción A');
    expect(typeof response.body.createdAt).toBe('string');
    expect(response.body.sections).toHaveLength(2);
    expect(
      response.body.sections.map(
        (section: { clave: string; seccion: string }) =>
          `${section.clave}-${section.seccion}`,
      ),
    ).toEqual(['FIS201-B', 'MAT101-A']);
    expect(response.body.sections[1].horarios).toEqual([
      {
        dia: 'Lunes',
        horaInicio: '09:00',
        horaFin: '10:00',
        salon: 'A-1',
      },
    ]);
    expect(response.body.sections[1].isActive).toBe(true);

    const schedules = await prisma.savedSchedule.findMany({
      where: { userId: userA.id },
      include: { items: true },
    });
    expect(schedules).toHaveLength(1);
    expect(schedules[0].items).toHaveLength(2);
  });

  it('has no overlaps for a normal combination', async () => {
    const response = await save(userA, 'Opción A', [
      offeringA,
      offeringB,
    ]).expect(201);

    expect(response.body.overlaps).toEqual([]);
  });

  it('shows «con empalme» data for a saved combination that uses the extra hour', async () => {
    const professor = await prisma.professor.findFirstOrThrow({
      where: { name: { in: professorNames } },
    });
    const long = await prisma.courseOffering.create({
      data: {
        subjectId: subjectA.id,
        professorId: professor.id,
        section: 'F',
      },
    });
    const extra = await prisma.courseOffering.create({
      data: {
        subjectId: subjectB.id,
        professorId: professor.id,
        section: 'F',
      },
    });
    await prisma.classSession.createMany({
      data: [
        {
          offeringId: long.id,
          weekday: 'FRIDAY',
          startMin: 720,
          endMin: 840,
          classroom: 'M-F',
        },
        {
          offeringId: extra.id,
          weekday: 'FRIDAY',
          startMin: 780,
          endMin: 840,
          classroom: 'F-F',
        },
      ],
    });

    const saved = await save(userA, 'Con empalme', [long.id, extra.id]).expect(
      201,
    );
    const expected = [
      {
        subjectId: subjectA.id,
        materia: 'Cálculo',
        otherSubjectId: subjectB.id,
        dia: 'Viernes',
        horaInicio: '13:00',
        horaFin: '14:00',
        minutos: 60,
      },
    ];

    expect(saved.body.overlaps).toEqual(expected);

    const listed = await request(app.getHttpServer())
      .get('/api/saved-schedules')
      .set('Cookie', sessionCookie(userA))
      .expect(200);
    expect(listed.body[0].overlaps).toEqual(expected);

    await prisma.savedSchedule.deleteMany({ where: { userId: userA.id } });
    await prisma.courseOffering.deleteMany({
      where: { id: { in: [long.id, extra.id] } },
    });
  });

  it('rejects a duplicate combination regardless of order', async () => {
    await save(userA, 'Opción A', [offeringA, offeringB]).expect(201);

    const response = await save(userA, 'Opción A bis', [
      offeringB,
      offeringA,
    ]).expect(409);

    expect(response.body.statusCode).toBe(409);
    const count = await prisma.savedSchedule.count({
      where: { userId: userA.id },
    });
    expect(count).toBe(1);
  });

  it('isolates saved schedules between users', async () => {
    const saved = await save(userA, 'Opción A', [offeringA, offeringB]).expect(
      201,
    );

    const userAList = await list(userA).expect(200);
    expect(userAList.body).toHaveLength(1);
    expect(userAList.body[0].id).toBe(saved.body.id);

    const userBList = await list(userB).expect(200);
    expect(userBList.body).toEqual([]);
  });

  it('returns an empty list for a user without schedules', async () => {
    const response = await list(userA).expect(200);
    expect(response.body).toEqual([]);
  });

  it('lists every saved schedule for the user', async () => {
    await save(userA, 'Opción A', [offeringA]).expect(201);
    await save(userA, 'Opción B', [offeringB]).expect(201);

    const response = await list(userA).expect(200);

    expect(response.body).toHaveLength(2);
    expect(
      response.body.map((schedule: { name: string }) => schedule.name),
    ).toEqual(expect.arrayContaining(['Opción A', 'Opción B']));
  });

  it('keeps inactive offerings with isActive false', async () => {
    const saved = await save(userA, 'Opción A', [offeringA]).expect(201);

    await prisma.courseOffering.update({
      where: { id: offeringA },
      data: { isActive: false },
    });

    try {
      const response = await list(userA).expect(200);
      const schedule = response.body.find(
        (item: { id: string }) => item.id === saved.body.id,
      );

      expect(schedule.sections[0].isActive).toBe(false);
      expect(schedule.sections[0].clave).toBe('MAT101');
      expect(schedule.sections[0].horarios).toHaveLength(1);
    } finally {
      await prisma.courseOffering.update({
        where: { id: offeringA },
        data: { isActive: true },
      });
    }
  });

  it('returns 404 for an unknown offering', async () => {
    const response = await save(userA, 'Opción', [randomUUID()]).expect(404);
    expect(response.body.statusCode).toBe(404);

    const count = await prisma.savedSchedule.count({
      where: { userId: userA.id },
    });
    expect(count).toBe(0);
  });

  it('rejects an empty name or offering list', async () => {
    await save(userA, '   ', [offeringA]).expect(400);
    await save(userA, 'Opción', []).expect(400);
  });

  it('deletes a saved schedule', async () => {
    const saved = await save(userA, 'Opción A', [offeringA, offeringB]).expect(
      201,
    );

    await remove(userA, saved.body.id).expect(204);

    const response = await list(userA).expect(200);
    expect(response.body).toEqual([]);

    const count = await prisma.savedSchedule.count({
      where: { userId: userA.id },
    });
    expect(count).toBe(0);
  });

  it('renames a saved schedule and keeps it when listing again', async () => {
    const saved = await save(userA, 'Opción A', [offeringA, offeringB]).expect(
      201,
    );

    const response = await rename(userA, saved.body.id, {
      name: '  Mañanas  ',
    }).expect(200);

    expect(response.body.name).toBe('Mañanas');
    expect(response.body.createdAt).toBe(saved.body.createdAt);
    expect(response.body.sections).toEqual(saved.body.sections);

    const listed = await list(userA).expect(200);
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0].name).toBe('Mañanas');
  });

  it('rejects an empty, missing or non-text name and a malformed id', async () => {
    const saved = await save(userA, 'Opción A', [offeringA]).expect(201);

    await rename(userA, saved.body.id, { name: '   ' }).expect(400);
    await rename(userA, saved.body.id, {}).expect(400);
    await rename(userA, saved.body.id, { name: 42 }).expect(400);
    await rename(userA, 'not-a-uuid', { name: 'Nuevo' }).expect(400);

    const listed = await list(userA).expect(200);
    expect(listed.body[0].name).toBe('Opción A');
  });

  it('answers 404 the same way for a foreign and an unknown schedule', async () => {
    const saved = await save(userA, 'Opción A', [offeringA]).expect(201);

    const foreign = await rename(userB, saved.body.id, {
      name: 'Robado',
    }).expect(404);
    const unknown = await rename(userA, randomUUID(), {
      name: 'Nuevo',
    }).expect(404);

    expect(foreign.body.message).toBe(unknown.body.message);

    const listed = await list(userA).expect(200);
    expect(listed.body[0].name).toBe('Opción A');
  });

  it('rejects deleting a foreign or unknown schedule', async () => {
    const saved = await save(userA, 'Opción A', [offeringA]).expect(201);

    await remove(userB, saved.body.id).expect(404);
    await remove(userA, randomUUID()).expect(404);

    const response = await list(userA).expect(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].id).toBe(saved.body.id);
  });

  it('keeps the other schedules after deleting one', async () => {
    const first = await save(userA, 'Opción A', [offeringA]).expect(201);
    await save(userA, 'Opción B', [offeringB]).expect(201);

    await remove(userA, first.body.id).expect(204);

    const response = await list(userA).expect(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].name).toBe('Opción B');
  });
});

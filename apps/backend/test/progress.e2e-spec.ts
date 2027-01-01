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
import { ProgressModule } from '../src/progress/progress.module.js';
import {
  authCookie,
  createTestUser,
  type TestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-prg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const emptyPlanCode = `${planCode}-empty`;
const professorName = `Profesor ${planCode}`;

describeDb('Progress API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plan: AcademicPlan;
  let subjectA: Subject;
  let subjectB: Subject;
  let notOffered: Subject;
  let userA: TestUser;
  let userB: TestUser;
  const emails: string[] = [];

  async function deletePlan(code: string): Promise<void> {
    const existing = await prisma.academicPlan.findUnique({
      where: { code },
      select: { id: true },
    });

    if (existing) {
      await prisma.courseOffering.deleteMany({
        where: { subject: { planId: existing.id } },
      });
      await prisma.subject.deleteMany({ where: { planId: existing.id } });
      await prisma.academicPlan.delete({ where: { id: existing.id } });
    }
  }

  async function cleanup(): Promise<void> {
    await deletePlan(emptyPlanCode);
    await deletePlan(planCode);
    await prisma.professor.deleteMany({ where: { name: professorName } });
    await deleteTestUsers(prisma, emails);
  }

  function sessionToken(user: User): string {
    return signSessionToken(user.id, user.tokenVersion);
  }

  function listProgress(user: User) {
    return request(app.getHttpServer())
      .get('/api/progress/subjects')
      .query({ plan: planCode })
      .set('Cookie', authCookie(sessionToken(user)));
  }

  function putApproval(user: User, subjectId: string, approved: unknown) {
    return request(app.getHttpServer())
      .put(`/api/progress/subjects/${subjectId}/approval`)
      .set('Cookie', authCookie(sessionToken(user)))
      .send({ approved });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
        ProgressModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);

    await cleanup();

    plan = await prisma.academicPlan.create({
      data: { code: planCode, name: 'Plan E2E Progress' },
    });
    await prisma.academicPlan.create({
      data: { code: emptyPlanCode, name: 'Plan E2E Vacío' },
    });
    subjectA = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'PRG-201',
        name: 'Cálculo',
        credits: 4,
      },
    });
    subjectB = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'PRG-102',
        name: 'Física',
        credits: null,
      },
    });
    notOffered = await prisma.subject.create({
      data: {
        planId: plan.id,
        code: 'PRG-301',
        name: 'Química',
        credits: 5,
      },
    });

    // Only subjects with an active group are listed: Química's group is gone.
    const professor = await prisma.professor.create({
      data: { name: professorName },
    });
    await prisma.courseOffering.createMany({
      data: [
        { subjectId: subjectA.id, professorId: professor.id, section: 'A' },
        { subjectId: subjectB.id, professorId: professor.id, section: 'A' },
        {
          subjectId: notOffered.id,
          professorId: professor.id,
          section: 'A',
          isActive: false,
        },
      ],
    });

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    userA = await createTestUser(prisma, {
      email: `progress-a-${suffix}@example.com`,
      planId: plan.id,
    });
    userB = await createTestUser(prisma, {
      email: `progress-b-${suffix}@example.com`,
      planId: plan.id,
    });
    emails.push(userA.email, userB.email);
  }, 45_000);

  beforeEach(async () => {
    await prisma.approvedSubject.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('requires a session', async () => {
    await request(app.getHttpServer())
      .get('/api/progress/subjects')
      .query({ plan: planCode })
      .expect(401);

    await request(app.getHttpServer())
      .put(`/api/progress/subjects/${subjectA.id}/approval`)
      .send({ approved: true })
      .expect(401);
  });

  it('marks a subject and stays idempotent when repeated', async () => {
    const first = await putApproval(userA, subjectA.id, true).expect(200);

    expect(first.body).toEqual({
      subjectId: subjectA.id,
      approved: true,
    });

    await putApproval(userA, subjectA.id, true).expect(200);

    const rows = await prisma.approvedSubject.findMany({
      where: { userId: userA.id, subjectId: subjectA.id },
    });
    expect(rows).toHaveLength(1);
  });

  it('unmarks a subject and stays idempotent when repeated', async () => {
    await putApproval(userA, subjectA.id, true).expect(200);

    const response = await putApproval(userA, subjectA.id, false).expect(200);
    expect(response.body).toEqual({
      subjectId: subjectA.id,
      approved: false,
    });

    await putApproval(userA, subjectA.id, false).expect(200);

    const count = await prisma.approvedSubject.count({
      where: { userId: userA.id, subjectId: subjectA.id },
    });
    expect(count).toBe(0);
  });

  it('lists the offered subjects with the approval state of the requesting user', async () => {
    await putApproval(userA, subjectA.id, true).expect(200);

    const first = await listProgress(userA).expect(200);
    expect(first.body).toEqual({
      plan: planCode,
      subjects: [
        {
          subjectId: subjectB.id,
          clave: 'PRG-102',
          materia: 'Física',
          creditos: null,
          approved: false,
        },
        {
          subjectId: subjectA.id,
          clave: 'PRG-201',
          materia: 'Cálculo',
          creditos: 4,
          approved: true,
        },
      ],
    });

    const second = await listProgress(userB).expect(200);
    expect(
      second.body.subjects.map(
        (subject: { approved: boolean }) => subject.approved,
      ),
    ).toEqual([false, false]);
  });

  it('hides subjects without an active group but keeps their approval', async () => {
    await putApproval(userA, notOffered.id, true).expect(200);

    const response = await listProgress(userA).expect(200);
    expect(
      response.body.subjects.map((subject: { clave: string }) => subject.clave),
    ).toEqual(['PRG-102', 'PRG-201']);

    const stored = await prisma.approvedSubject.count({
      where: { userId: userA.id, subjectId: notOffered.id },
    });
    expect(stored).toBe(1);
  });

  it('returns an empty grid for a career without subjects', async () => {
    const empty = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: emptyPlanCode },
    });
    const student = await createTestUser(prisma, {
      email: `progress-empty-${Date.now()}@example.com`,
      planId: empty.id,
    });
    emails.push(student.email);

    const response = await request(app.getHttpServer())
      .get('/api/progress/subjects')
      .set('Cookie', authCookie(sessionToken(student)))
      .expect(200);

    expect(response.body).toEqual({ plan: emptyPlanCode, subjects: [] });
  });

  it('ignores the plan parameter: the career comes from the account', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/progress/subjects')
      .query({ plan: emptyPlanCode })
      .set('Cookie', authCookie(sessionToken(userA)))
      .expect(200);

    expect(response.body.plan).toBe(planCode);
  });

  it('asks for a career first when the account has none', async () => {
    const student = await createTestUser(prisma, {
      email: `progress-none-${Date.now()}@example.com`,
    });
    emails.push(student.email);

    await request(app.getHttpServer())
      .get('/api/progress/subjects')
      .set('Cookie', authCookie(sessionToken(student)))
      .expect(409);
    await putApproval(student, subjectA.id, true).expect(409);
  });

  it('does not find a subject of another career', async () => {
    const empty = await prisma.academicPlan.findUniqueOrThrow({
      where: { code: emptyPlanCode },
    });
    const student = await createTestUser(prisma, {
      email: `progress-other-${Date.now()}@example.com`,
      planId: empty.id,
    });
    emails.push(student.email);

    await putApproval(student, subjectA.id, true).expect(404);
  });

  it('does not let one user change another user progress', async () => {
    await putApproval(userA, subjectA.id, true).expect(200);
    await putApproval(userB, subjectA.id, false).expect(200);

    const userARow = await prisma.approvedSubject.findUnique({
      where: {
        userId_subjectId: { userId: userA.id, subjectId: subjectA.id },
      },
    });
    expect(userARow).not.toBeNull();

    const userAView = await listProgress(userA).expect(200);
    const userASubject = userAView.body.subjects.find(
      (subject: { subjectId: string }) => subject.subjectId === subjectA.id,
    );
    expect(userASubject.approved).toBe(true);

    const userBView = await listProgress(userB).expect(200);
    const userBSubject = userBView.body.subjects.find(
      (subject: { subjectId: string }) => subject.subjectId === subjectA.id,
    );
    expect(userBSubject.approved).toBe(false);
  });

  it('returns 404 for an unknown subject', async () => {
    await putApproval(userA, randomUUID(), true).expect(404);
  });

  it('rejects a non-boolean approval and a malformed subject id', async () => {
    await putApproval(userA, subjectA.id, 'yes').expect(400);

    await request(app.getHttpServer())
      .put('/api/progress/subjects/not-a-uuid/approval')
      .set('Cookie', authCookie(sessionToken(userA)))
      .send({ approved: true })
      .expect(400);
  });
});

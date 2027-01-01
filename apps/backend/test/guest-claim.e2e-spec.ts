import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService, EmailConflictError } from '../src/auth/auth.service.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestGuest,
  createTestUser,
  deleteTestUsers,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const short = Math.random().toString(36).slice(2, 6);

describeDb('Guest sign-in with Google (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let auth: AuthService;
  let planA: string;
  let planB: string;
  const subjects: string[] = [];
  const professors: string[] = [];
  const userIds: string[] = [];
  const emails: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    auth = app.get(AuthService);

    const a = await prisma.academicPlan.create({
      data: { code: `e2ea-${short}`, name: 'CARRERA A' },
    });
    const b = await prisma.academicPlan.create({
      data: { code: `e2eb-${short}`, name: 'CARRERA B' },
    });
    planA = a.id;
    planB = b.id;
    // s0, s1, s2 in career A; s3 in career B.
    for (const [i, planId] of [planA, planA, planA, planB].entries()) {
      const subject = await prisma.subject.create({
        data: { planId, code: `M${i}-${short}`, name: `Materia ${i}` },
      });
      subjects.push(subject.id);
    }
    for (let i = 0; i < 2; i++) {
      const professor = await prisma.professor.create({
        data: { name: `Profesor claim ${i} ${suffix}` },
      });
      professors.push(professor.id);
    }
  }, 45_000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await deleteTestUsers(prisma, emails);
    await prisma.professor.deleteMany({ where: { id: { in: professors } } });
    await prisma.subject.deleteMany({ where: { id: { in: subjects } } });
    await prisma.academicPlan.deleteMany({
      where: { id: { in: [planA, planB] } },
    });
    await app.close();
  });

  async function seedGuestData(guestId: string) {
    await prisma.approvedSubject.createMany({
      data: [subjects[0], subjects[1], subjects[3]].map((subjectId) => ({
        userId: guestId,
        subjectId,
      })),
    });
    await prisma.subjectSelection.createMany({
      data: [subjects[2], subjects[3]].map((subjectId) => ({
        userId: guestId,
        subjectId,
      })),
    });
    await prisma.professorExclusion.create({
      data: {
        userId: guestId,
        subjectId: subjects[0],
        professorId: professors[0],
      },
    });
    await prisma.savedSchedule.createMany({
      data: [
        { userId: guestId, name: 'Guest 1' },
        { userId: guestId, name: 'Guest 2' },
      ],
    });
  }

  function profile(label: string) {
    const email = `claim-${label}-${suffix}@example.com`;
    emails.push(email);
    return {
      googleId: `google-claim-${label}-${suffix}`,
      email,
      name: `Claim ${label}`,
      photoUrl: null,
    };
  }

  it('turns the guest into the new Google account, keeping every row', async () => {
    const guest = await createTestGuest(prisma, { planId: planA });
    userIds.push(guest.id);
    await seedGuestData(guest.id);
    const input = profile('new');

    const result = await auth.signInWithGoogle(input, guest.id);

    expect(result.merged).toBe(false);
    expect(result.user).toMatchObject({
      id: guest.id,
      isGuest: false,
      googleId: input.googleId,
      email: input.email,
      name: input.name,
      planId: planA,
    });
    expect(
      await prisma.approvedSubject.count({ where: { userId: guest.id } }),
    ).toBe(3);
    expect(
      await prisma.savedSchedule.count({ where: { userId: guest.id } }),
    ).toBe(2);
  });

  it('merges the guest into an existing account without removing anything', async () => {
    const input = profile('existing');
    const account = await createTestUser(prisma, {
      googleId: input.googleId,
      email: input.email,
      name: input.name,
      planId: planA,
    });
    await prisma.user.update({
      where: { id: account.id },
      data: { earliestStartMin: 420, latestEndMin: 1080 },
    });
    // The account already has overlapping and own data.
    await prisma.approvedSubject.createMany({
      data: [subjects[1], subjects[2]].map((subjectId) => ({
        userId: account.id,
        subjectId,
      })),
    });
    await prisma.subjectSelection.create({
      data: { userId: account.id, subjectId: subjects[3] },
    });
    await prisma.professorExclusion.createMany({
      data: professors.map((professorId) => ({
        userId: account.id,
        subjectId: subjects[0],
        professorId,
      })),
    });
    await prisma.savedSchedule.create({
      data: { userId: account.id, name: 'Account 1' },
    });

    const guest = await createTestGuest(prisma, { planId: planB });
    await prisma.user.update({
      where: { id: guest.id },
      data: { earliestStartMin: 600, latestEndMin: 900 },
    });
    await seedGuestData(guest.id);

    const result = await auth.signInWithGoogle(input, guest.id);

    expect(result.merged).toBe(true);
    expect(result.user.id).toBe(account.id);
    // Career and range of the account are kept.
    expect(result.user).toMatchObject({
      planId: planA,
      earliestStartMin: 420,
      latestEndMin: 1080,
    });
    const approved = await prisma.approvedSubject.findMany({
      where: { userId: account.id },
    });
    expect(approved.map((row) => row.subjectId).sort()).toEqual(
      [subjects[0], subjects[1], subjects[2], subjects[3]].sort(),
    );
    const selected = await prisma.subjectSelection.findMany({
      where: { userId: account.id },
    });
    expect(selected.map((row) => row.subjectId).sort()).toEqual(
      [subjects[2], subjects[3]].sort(),
    );
    expect(
      await prisma.professorExclusion.count({ where: { userId: account.id } }),
    ).toBe(2);
    expect(
      (await prisma.savedSchedule.findMany({ where: { userId: account.id } }))
        .map((row) => row.name)
        .sort(),
    ).toEqual(['Account 1', 'Guest 1', 'Guest 2']);
    expect(await prisma.user.count({ where: { id: guest.id } })).toBe(0);
  });

  it('gives the guest career and range to an account that has none', async () => {
    const input = profile('empty');
    const account = await createTestUser(prisma, {
      googleId: input.googleId,
      email: input.email,
      name: input.name,
    });
    const guest = await createTestGuest(prisma, { planId: planB });
    await prisma.user.update({
      where: { id: guest.id },
      data: { earliestStartMin: 600, latestEndMin: 900 },
    });

    const result = await auth.signInWithGoogle(input, guest.id);

    expect(result.merged).toBe(true);
    expect(result.user).toMatchObject({
      id: account.id,
      planId: planB,
      earliestStartMin: 600,
      latestEndMin: 900,
    });
  });

  it('rejects an email owned by another identity and changes nothing', async () => {
    const owner = profile('owner');
    await createTestUser(prisma, owner);
    const guest = await createTestGuest(prisma, { planId: planA });
    userIds.push(guest.id);
    await seedGuestData(guest.id);

    await expect(
      auth.signInWithGoogle(
        {
          ...owner,
          googleId: `other-${suffix}`,
        },
        guest.id,
      ),
    ).rejects.toBeInstanceOf(EmailConflictError);

    const still = await prisma.user.findUniqueOrThrow({
      where: { id: guest.id },
    });
    expect(still).toMatchObject({ isGuest: true, googleId: null, email: null });
  });

  it('rolls everything back when the merge fails midway', async () => {
    const input = profile('rollback');
    const account = await createTestUser(prisma, {
      googleId: input.googleId,
      email: input.email,
      name: input.name,
    });
    const guest = await createTestGuest(prisma, { planId: planA });
    userIds.push(guest.id);
    await seedGuestData(guest.id);

    // Fail on the last write that touches saved schedules, after the set
    // unions have already been written inside the transaction.
    const original = prisma.$transaction.bind(prisma) as (
      fn: (tx: unknown) => Promise<unknown>,
    ) => Promise<unknown>;
    const spy = vi.spyOn(prisma, '$transaction').mockImplementation(((
      fn: (tx: never) => Promise<unknown>,
    ) =>
      original((tx) =>
        fn(
          new Proxy(tx as object, {
            get(target, prop, receiver) {
              if (prop === 'savedSchedule') {
                return {
                  updateMany: () => Promise.reject(new Error('boom')),
                };
              }
              return Reflect.get(target, prop, receiver) as unknown;
            },
          }) as never,
        ),
      )) as never);

    try {
      await expect(auth.signInWithGoogle(input, guest.id)).rejects.toThrow(
        'boom',
      );
    } finally {
      spy.mockRestore();
    }

    expect(
      await prisma.approvedSubject.count({ where: { userId: account.id } }),
    ).toBe(0);
    expect(
      await prisma.savedSchedule.count({ where: { userId: guest.id } }),
    ).toBe(2);
    const still = await prisma.user.findUniqueOrThrow({
      where: { id: guest.id },
    });
    expect(still.isGuest).toBe(true);
  });

  it('behaves as before without a guest', async () => {
    const input = profile('plain');
    const first = await auth.signInWithGoogle(input, null);
    const second = await auth.signInWithGoogle(
      { ...input, name: 'Renamed' },
      null,
    );

    expect(first.merged).toBe(false);
    expect(second.user.id).toBe(first.user.id);
    expect(second.user.name).toBe('Renamed');
  });

  it('treats a guest id that is gone or not a guest as no guest', async () => {
    const input = profile('stale');
    const result = await auth.signInWithGoogle(
      input,
      '00000000-0000-4000-8000-000000000000',
    );
    expect(result).toMatchObject({ merged: false });
    expect(result.user.googleId).toBe(input.googleId);
  });
});

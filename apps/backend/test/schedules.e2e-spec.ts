import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import type {
  AcademicPlan,
  Professor,
  Subject,
} from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SchedulesModule } from '../src/schedules/schedules.module.js';
import {
  authCookie,
  createTestUser,
  type TestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;
const planCode = `e2e-sch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface CombinationBody {
  sections: Array<{
    clave: string;
    seccion: string;
    horarios: Array<{
      dia: string;
      horaInicio: string;
      horaFin: string;
      salon: string;
    }>;
  }>;
}

describeDb('Schedules API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plan: AcademicPlan;
  let subjectA: Subject;
  let subjectB: Subject;
  let professorAna: Professor;
  let user: TestUser;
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

  function sessionCookie(): string {
    return authCookie(signSessionToken(user.id, user.tokenVersion));
  }

  function generate(body?: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/schedules/generate')
      .set('Cookie', sessionCookie())
      .send(body ?? {});
  }

  function toMinutes(value: string): number {
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  }

  function assertNoOverlaps(combinations: CombinationBody[]): void {
    for (const combination of combinations) {
      const sessions = combination.sections.flatMap((section) =>
        section.horarios.map((session) => ({
          day: session.dia,
          start: toMinutes(session.horaInicio),
          end: toMinutes(session.horaFin),
        })),
      );

      for (let i = 0; i < sessions.length; i += 1) {
        for (let j = i + 1; j < sessions.length; j += 1) {
          const left = sessions[i];
          const right = sessions[j];
          const overlaps =
            left.day === right.day &&
            left.start < right.end &&
            right.start < left.end;

          expect(overlaps).toBe(false);
        }
      }
    }
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
        SchedulesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);

    await cleanup();

    plan = await prisma.academicPlan.create({
      data: { code: planCode, name: 'Plan E2E Horarios' },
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
    const carla = await prisma.professor.create({
      data: { name: `Carla E2E ${suffix}` },
    });
    professorAna = ana;
    professorNames.push(ana.name, beto.name, carla.name);

    const fisicaA = await prisma.courseOffering.create({
      data: { subjectId: subjectB.id, professorId: ana.id, section: 'A' },
    });
    const fisicaB = await prisma.courseOffering.create({
      data: { subjectId: subjectB.id, professorId: beto.id, section: 'B' },
    });
    const calculoA = await prisma.courseOffering.create({
      data: { subjectId: subjectA.id, professorId: carla.id, section: 'A' },
    });
    const calculoB = await prisma.courseOffering.create({
      data: { subjectId: subjectA.id, professorId: ana.id, section: 'B' },
    });
    const inactive = await prisma.courseOffering.create({
      data: {
        subjectId: subjectA.id,
        professorId: beto.id,
        section: 'C',
        isActive: false,
      },
    });

    await prisma.classSession.createMany({
      data: [
        {
          offeringId: fisicaA.id,
          weekday: 'MONDAY',
          startMin: 540,
          endMin: 600,
          classroom: 'F-A',
        },
        {
          offeringId: fisicaB.id,
          weekday: 'WEDNESDAY',
          startMin: 900,
          endMin: 960,
          classroom: 'F-B',
        },
        {
          offeringId: calculoA.id,
          weekday: 'MONDAY',
          startMin: 540,
          endMin: 600,
          classroom: 'M-A',
        },
        {
          offeringId: calculoB.id,
          weekday: 'TUESDAY',
          startMin: 540,
          endMin: 600,
          classroom: 'M-B',
        },
        {
          offeringId: inactive.id,
          weekday: 'THURSDAY',
          startMin: 540,
          endMin: 600,
          classroom: 'M-C',
        },
      ],
    });

    user = await createTestUser(prisma, {
      email: `schedules-${suffix}@example.com`,
      planId: plan.id,
    });
    emails.push(user.email);
  }, 45_000);

  beforeEach(async () => {
    await prisma.subjectSelection.deleteMany({
      where: { userId: user.id },
    });
    await prisma.professorExclusion.deleteMany({
      where: { userId: user.id },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { earliestStartMin: null, latestEndMin: null },
    });
    await prisma.subjectSelection.createMany({
      data: [
        { userId: user.id, subjectId: subjectA.id },
        { userId: user.id, subjectId: subjectB.id },
      ],
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 45_000);

  it('requires a session', async () => {
    await request(app.getHttpServer())
      .post('/api/schedules/generate')
      .send({})
      .expect(401);
  });

  it('generates one non-overlapping combination per valid section set', async () => {
    const response = await generate().expect(200);

    expect(response.body.total).toBe(3);
    expect(response.body.returned).toBe(3);
    expect(response.body.truncated).toBe(false);
    expect(response.body.emptyReason).toBeNull();
    expect(response.body.combinations).toHaveLength(3);

    expect(
      response.body.combinations.map((combination: CombinationBody) =>
        combination.sections.map(
          (section) => `${section.clave}-${section.seccion}`,
        ),
      ),
    ).toEqual([
      ['FIS201-A', 'MAT101-B'],
      ['FIS201-B', 'MAT101-A'],
      ['FIS201-B', 'MAT101-B'],
    ]);

    for (const combination of response.body.combinations) {
      expect(combination.sections).toHaveLength(2);
      expect(
        new Set(
          combination.sections.map(
            (section: { clave: string }) => section.clave,
          ),
        ).size,
      ).toBe(2);
    }

    expect(response.body.combinations[0].sections[0].horarios).toEqual([
      {
        dia: 'Lunes',
        horaInicio: '09:00',
        horaFin: '10:00',
        salon: 'F-A',
      },
    ]);

    assertNoOverlaps(response.body.combinations);
  });

  it('names the professor of each section by id', async () => {
    const response = await generate().expect(200);
    const section = response.body.combinations
      .flatMap(
        (combination: {
          sections: Array<{ profesor: string; professorId: string }>;
        }) => combination.sections,
      )
      .find(
        (item: { profesor: string }) => item.profesor === professorAna.name,
      );

    expect(section?.professorId).toBe(professorAna.id);
  });

  it('returns the same combinations for the same input', async () => {
    const first = await generate().expect(200);
    const second = await generate().expect(200);

    expect(second.body).toEqual(first.body);
  });

  it('limits the response and reports the full total', async () => {
    const response = await generate({ limit: 1 }).expect(200);

    expect(response.body.total).toBe(3);
    expect(response.body.returned).toBe(1);
    expect(response.body.truncated).toBe(true);
    expect(response.body.combinations).toHaveLength(1);
  });

  it('rejects an invalid limit', async () => {
    await generate({ limit: 0 }).expect(400);
  });

  it('respects professor exclusions', async () => {
    await prisma.professorExclusion.create({
      data: {
        userId: user.id,
        subjectId: subjectA.id,
        professorId: professorAna.id,
      },
    });

    const response = await generate().expect(200);

    expect(response.body.total).toBe(1);
    expect(
      response.body.combinations[0].sections.map(
        (section: { clave: string; seccion: string }) =>
          `${section.clave}-${section.seccion}`,
      ),
    ).toEqual(['FIS201-B', 'MAT101-A']);
    expect(
      response.body.combinations[0].sections.some(
        (section: { clave: string; profesor: string }) =>
          section.clave === 'MAT101' && section.profesor === professorAna.name,
      ),
    ).toBe(false);
  });

  it('respects the stored hour range', async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { earliestStartMin: null, latestEndMin: 720 },
    });

    const response = await generate().expect(200);

    expect(response.body.total).toBe(1);
    expect(
      response.body.combinations[0].sections.map(
        (section: { clave: string; seccion: string }) =>
          `${section.clave}-${section.seccion}`,
      ),
    ).toEqual(['FIS201-A', 'MAT101-B']);

    for (const section of response.body.combinations[0].sections) {
      for (const session of section.horarios) {
        expect(toMinutes(session.horaFin)).toBeLessThanOrEqual(720);
      }
    }
  });

  it('ignores inactive offerings', async () => {
    const response = await generate().expect(200);

    expect(response.body.total).toBe(3);

    for (const combination of response.body.combinations) {
      expect(
        combination.sections.some(
          (section: { clave: string; seccion: string }) =>
            section.clave === 'MAT101' && section.seccion === 'C',
        ),
      ).toBe(false);
    }
  });

  it('rejects an empty selection', async () => {
    await prisma.subjectSelection.deleteMany({
      where: { userId: user.id },
    });

    await generate().expect(400);
  });

  it('explains a subject without active offerings', async () => {
    await prisma.courseOffering.updateMany({
      where: { subjectId: subjectB.id },
      data: { isActive: false },
    });

    try {
      const response = await generate().expect(200);

      expect(response.body.total).toBe(0);
      expect(response.body.emptyReason).toContain('FIS201');
    } finally {
      await prisma.courseOffering.updateMany({
        where: { subjectId: subjectB.id },
        data: { isActive: true },
      });
    }
  });

  it('explains when the hour range leaves a subject without sections', async () => {
    await prisma.user.update({
      where: { id: user.id },
      data: { earliestStartMin: 720, latestEndMin: null },
    });

    const response = await generate().expect(200);

    expect(response.body.total).toBe(0);
    expect(response.body.emptyReason).toContain('MAT101');
    expect(response.body.emptyReason).toContain('rango de horas');
    expect(response.body.totalWithoutFilters).toBeGreaterThan(0);
  });

  it('applies the sort before the limit and keeps the total', async () => {
    const unsorted = await generate().expect(200);
    const sorted = await generate({ sort: 'EARLIEST_EXIT', limit: 1 }).expect(
      200,
    );
    const lastEnd = (combination: {
      sections: Array<{ horarios: Array<{ horaFin: string }> }>;
    }) =>
      Math.max(
        ...combination.sections.flatMap((section) =>
          section.horarios.map((session) => toMinutes(session.horaFin)),
        ),
      );
    const earliest = Math.min(...unsorted.body.combinations.map(lastEnd));

    expect(sorted.body.total).toBe(unsorted.body.total);
    expect(sorted.body.returned).toBe(1);
    expect(lastEnd(sorted.body.combinations[0])).toBe(earliest);
  });

  it('answers the same without sort as before (SC-005 fields)', async () => {
    const response = await generate().expect(200);

    expect(response.body.totalWithoutFilters).toBe(response.body.total);
    expect(response.body.blockingFilters).toEqual([]);
    expect(response.body.ignoredPinnedOfferingIds).toEqual([]);
  });

  async function offeringIdOf(clave: string, seccion: string) {
    const response = await generate().expect(200);

    for (const combination of response.body.combinations) {
      for (const section of combination.sections) {
        if (section.clave === clave && section.seccion === seccion) {
          return section.offeringId as string;
        }
      }
    }

    throw new Error(`No offering ${clave}-${seccion} in the fixture`);
  }

  it('drops the options that touch a blocked time on the chosen days', async () => {
    const everyDay = await generate({
      blockedTimes: [{ desde: '15:00', hasta: '16:00', dias: [] }],
    }).expect(200);

    expect(everyDay.body.total).toBe(1);
    expect(everyDay.body.totalWithoutFilters).toBe(3);
    assertNoOverlaps(everyDay.body.combinations);

    const otherDay = await generate({
      blockedTimes: [{ desde: '15:00', hasta: '16:00', dias: ['Lunes'] }],
    }).expect(200);

    expect(otherDay.body.total).toBe(3);
  });

  it('keeps every option for «sin huecos» when no day has a gap', async () => {
    const response = await generate({ maxFreeMinutes: 0 }).expect(200);

    expect(response.body.total).toBe(3);
  });

  it('drops a subject from the generation only', async () => {
    const response = await generate({
      droppedSubjectIds: [subjectB.id],
    }).expect(200);

    expect(response.body.total).toBe(2);
    expect(
      response.body.combinations.every(
        (combination: CombinationBody) => combination.sections.length === 1,
      ),
    ).toBe(true);

    const selections = await prisma.subjectSelection.count({
      where: { userId: user.id },
    });
    expect(selections).toBe(2);
  });

  it('pins a group, and reports a pinned group that is not active', async () => {
    const calculoA = await offeringIdOf('MAT101', 'A');
    const pinned = await generate({ pinnedOfferingIds: [calculoA] }).expect(
      200,
    );

    expect(pinned.body.total).toBe(1);
    expect(pinned.body.combinations[0].sections[1].offeringId).toBe(calculoA);
    expect(pinned.body.totalWithoutFilters).toBe(3);

    const inactive = await prisma.courseOffering.findFirstOrThrow({
      where: { subjectId: subjectA.id, isActive: false },
    });
    const stale = await generate({
      pinnedOfferingIds: [inactive.id],
    }).expect(200);

    expect(stale.body.total).toBe(3);
    expect(stale.body.ignoredPinnedOfferingIds).toEqual([inactive.id]);
  });

  it('names the filters that leave zero options', async () => {
    const calculoA = await offeringIdOf('MAT101', 'A');
    const response = await generate({
      pinnedOfferingIds: [calculoA],
      blockedTimes: [{ desde: '15:00', hasta: '16:00', dias: [] }],
    }).expect(200);

    expect(response.body.total).toBe(0);
    expect(response.body.totalWithoutFilters).toBe(3);
    expect(response.body.emptyReason).toContain('filtros');
    expect(response.body.blockingFilters).toEqual([
      { kind: 'BLOCKED_TIME', index: 0, offeringId: null, totalWithout: 1 },
      { kind: 'PINNED', index: null, offeringId: calculoA, totalWithout: 1 },
    ]);
  });

  it.each([
    { blockedTimes: [{ desde: '15:15', hasta: '16:00', dias: [] }] },
    { blockedTimes: [{ desde: '16:00', hasta: '15:00', dias: [] }] },
    { blockedTimes: [{ desde: '15:00', hasta: '16:00', dias: ['Sábado'] }] },
    { maxFreeMinutes: -1 },
    { droppedSubjectIds: 'x' },
    { pinnedOfferingIds: ['a', 'a'] },
  ])('rejects the invalid panel setting %j', async (body) => {
    await generate(body).expect(400);
  });

  it('allows a class in the extra hour only for a subject the student marked', async () => {
    const professor = await prisma.professor.findFirstOrThrow({
      where: { id: professorAna.id },
    });
    const calculoLong = await prisma.courseOffering.create({
      data: {
        subjectId: subjectA.id,
        professorId: professor.id,
        section: 'F',
      },
    });
    const fisicaExtra = await prisma.courseOffering.create({
      data: {
        subjectId: subjectB.id,
        professorId: professor.id,
        section: 'F',
      },
    });

    try {
      await prisma.classSession.createMany({
        data: [
          {
            offeringId: calculoLong.id,
            weekday: 'FRIDAY',
            startMin: 720,
            endMin: 840,
            classroom: 'M-F',
          },
          {
            offeringId: fisicaExtra.id,
            weekday: 'FRIDAY',
            startMin: 780,
            endMin: 840,
            classroom: 'F-F',
          },
        ],
      });
      const pins = [calculoLong.id, fisicaExtra.id];

      const never = await generate({ pinnedOfferingIds: pins }).expect(200);
      expect(never.body.total).toBe(0);

      const wrongSubject = await generate({
        pinnedOfferingIds: pins,
        overlapSubjectIds: [subjectB.id],
      }).expect(200);
      expect(wrongSubject.body.total).toBe(0);

      const marked = await generate({
        pinnedOfferingIds: pins,
        overlapSubjectIds: [subjectA.id],
      }).expect(200);
      expect(marked.body.total).toBe(1);
      expect(marked.body.combinations[0].overlaps).toEqual([
        {
          subjectId: subjectA.id,
          materia: 'Cálculo',
          otherSubjectId: subjectB.id,
          dia: 'Viernes',
          horaInicio: '13:00',
          horaFin: '14:00',
          minutos: 60,
        },
      ]);
    } finally {
      await prisma.courseOffering.deleteMany({
        where: { id: { in: [calculoLong.id, fisicaExtra.id] } },
      });
    }
  });

  it('keeps every other combination free of overlaps when a subject is marked', async () => {
    const response = await generate({
      overlapSubjectIds: [subjectA.id],
    }).expect(200);

    expect(response.body.total).toBe(3);
    for (const combination of response.body.combinations) {
      expect(combination.overlaps).toEqual([]);
    }
    assertNoOverlaps(response.body.combinations);
  });

  it('rejects an invalid list of marked subjects', async () => {
    await generate({ overlapSubjectIds: 'x' }).expect(400);
    await generate({ overlapSubjectIds: ['a', 'a'] }).expect(400);
  });

  it('rejects an unknown sort', async () => {
    await generate({ sort: 'SHORTEST' as never }).expect(400);
  });
});

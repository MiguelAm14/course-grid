import 'dotenv/config';

import { readFileSync } from 'node:fs';
import { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestUser, deleteTestUsers } from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const MIGRATION = new URL(
  '../prisma/migrations/20261231233120_user_plan/migration.sql',
  import.meta.url,
);

/** The `-- FR-019 backfill` statement, limited to this test's users. */
function backfillSql(): string {
  const sql = readFileSync(MIGRATION, 'utf8');
  const statement = sql.slice(sql.indexOf('WITH user_plans AS'));

  return statement.replace(
    'WHERE c.user_id = u."id"',
    `WHERE u."email" LIKE 'backfill-%-${suffix}@example.com' AND c.user_id = u."id"`,
  );
}

describeDb('User career backfill (e2e)', () => {
  let prisma: PrismaService;
  const emails: string[] = [];
  const planCodes = [`1`, `bf-a-${suffix}`, `bf-z-${suffix}`];
  const created: { subjectIds: string[]; planIds: string[] } = {
    subjectIds: [],
    planIds: [],
  };

  async function user(name: string) {
    const email = `backfill-${name}-${suffix}@example.com`;
    emails.push(email);
    return createTestUser(prisma, { email });
  }

  async function subjectOf(code: string, clave: string) {
    const plan = await prisma.academicPlan.upsert({
      where: { code },
      update: {},
      create: { code, name: `PLAN ${code}` },
    });
    if (code !== '1') {
      created.planIds.push(plan.id);
    }
    const subject = await prisma.subject.create({
      data: { planId: plan.id, code: `${clave}-${suffix}`, name: clave },
    });
    created.subjectIds.push(subject.id);
    return subject;
  }

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService(process.env));
    await prisma.onModuleInit();
  }, 45_000);

  afterAll(async () => {
    await deleteTestUsers(prisma, emails);
    await prisma.subject.deleteMany({
      where: { id: { in: created.subjectIds } },
    });
    await prisma.academicPlan.deleteMany({
      where: { id: { in: created.planIds } },
    });
    await prisma.$disconnect();
  }, 45_000);

  it('assigns plan 1 when there is data of plan 1, the single career otherwise, and none when unclear', async () => {
    const [s1, sa, sz] = [
      await subjectOf(planCodes[0], 'BF1'),
      await subjectOf(planCodes[1], 'BFA'),
      await subjectOf(planCodes[2], 'BFZ'),
    ];

    const withPlanOne = await user('one');
    await prisma.approvedSubject.create({
      data: { userId: withPlanOne.id, subjectId: s1.id },
    });
    await prisma.subjectSelection.create({
      data: { userId: withPlanOne.id, subjectId: sa.id },
    });

    const onlyExclusion = await user('exclusion');
    const professor = await prisma.professor.create({
      data: { name: `Profesor backfill ${suffix}` },
    });
    await prisma.professorExclusion.create({
      data: {
        userId: onlyExclusion.id,
        subjectId: sa.id,
        professorId: professor.id,
      },
    });

    const mixed = await user('mixed');
    await prisma.approvedSubject.create({
      data: { userId: mixed.id, subjectId: sa.id },
    });
    await prisma.subjectSelection.create({
      data: { userId: mixed.id, subjectId: sz.id },
    });

    const onlyHours = await user('hours');
    await prisma.user.update({
      where: { id: onlyHours.id },
      data: { earliestStartMin: 420 },
    });
    const empty = await user('empty');

    await prisma.$executeRawUnsafe(backfillSql());

    const plans = new Map(
      (await prisma.academicPlan.findMany()).map((plan) => [
        plan.id,
        plan.code,
      ]),
    );
    const planOf = async (id: string) => {
      const row = await prisma.user.findUniqueOrThrow({ where: { id } });
      return row.planId ? plans.get(row.planId) : null;
    };

    expect(await planOf(withPlanOne.id)).toBe('1');
    expect(await planOf(onlyExclusion.id)).toBe(planCodes[1]);
    expect(await planOf(mixed.id)).toBeNull();
    expect(await planOf(onlyHours.id)).toBeNull();
    expect(await planOf(empty.id)).toBeNull();

    await prisma.professor.deleteMany({ where: { id: professor.id } });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Weekday } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CatalogPersistenceService } from './catalog-persistence.service.js';
import type { NormalizedOffering } from './catalog-mapper.js';

function normalized(
  clave: string,
  seccion = '1',
  profesor = 'Profesor Uno',
): NormalizedOffering {
  return {
    clave,
    materia: `Materia ${clave}`,
    profesor,
    seccion,
    creditos: null,
    sessions: [
      {
        weekday: Weekday.MONDAY,
        startMin: 540,
        endMin: 600,
        classroom: 'A-1',
      },
    ],
  };
}

describe('CatalogPersistenceService', () => {
  const tx = {
    academicPlan: { upsert: vi.fn() },
    courseOffering: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    subject: { upsert: vi.fn() },
    professor: { upsert: vi.fn() },
    classSession: { deleteMany: vi.fn(), createMany: vi.fn() },
  };

  const prisma = {
    $transaction: vi.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };

  let service: CatalogPersistenceService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CatalogPersistenceService(prisma as unknown as PrismaService);

    tx.academicPlan.upsert.mockResolvedValue({ id: 'plan-1' });
    tx.courseOffering.findMany.mockResolvedValue([]);
    tx.subject.upsert.mockResolvedValue({ id: 'subject-1' });
    tx.professor.upsert.mockResolvedValue({ id: 'professor-1' });
    tx.courseOffering.upsert.mockResolvedValue({ id: 'offering-1' });
    tx.courseOffering.updateMany.mockResolvedValue({ count: 0 });
    tx.classSession.deleteMany.mockResolvedValue({ count: 0 });
    tx.classSession.createMany.mockResolvedValue({ count: 1 });
  });

  it('rejects an empty scrape without opening a transaction', async () => {
    await expect(service.persist('a', [])).rejects.toMatchObject({
      code: 'EMPTY_RESULT',
    });

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('upserts the catalog and computes the counts', async () => {
    tx.courseOffering.findMany.mockResolvedValue([
      {
        subject: { code: 'MAT101' },
        professor: { name: 'Profesor Uno' },
        section: '1',
      },
    ]);
    tx.subject.upsert
      .mockResolvedValueOnce({ id: 'subject-1' })
      .mockResolvedValueOnce({ id: 'subject-2' });
    tx.courseOffering.upsert
      .mockResolvedValueOnce({ id: 'offering-1' })
      .mockResolvedValueOnce({ id: 'offering-2' });
    tx.courseOffering.updateMany.mockResolvedValue({ count: 3 });

    const counts = await service.persist('a', [
      normalized('MAT101'),
      normalized('FIS201', '2', 'Profesor Dos'),
    ]);

    expect(counts).toEqual({
      offeringsFound: 2,
      offeringsNew: 1,
      offeringsUpdated: 1,
      offeringsDeactivated: 3,
    });

    expect(tx.academicPlan.upsert).toHaveBeenCalledWith({
      where: { code: 'a' },
      update: {},
      create: { code: 'a' },
      select: { id: true },
    });

    expect(tx.subject.upsert).toHaveBeenNthCalledWith(1, {
      where: { planId_code: { planId: 'plan-1', code: 'MAT101' } },
      update: { name: 'Materia MAT101', credits: null },
      create: {
        planId: 'plan-1',
        code: 'MAT101',
        name: 'Materia MAT101',
        credits: null,
      },
      select: { id: true },
    });

    expect(tx.courseOffering.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        subjectId_professorId_section: {
          subjectId: 'subject-1',
          professorId: 'professor-1',
          section: '1',
        },
      },
      update: { isActive: true, lastSeenAt: expect.any(Date) },
      create: {
        subjectId: 'subject-1',
        professorId: 'professor-1',
        section: '1',
        isActive: true,
        lastSeenAt: expect.any(Date),
      },
      select: { id: true },
    });

    expect(tx.classSession.deleteMany).toHaveBeenCalledWith({
      where: { offeringId: 'offering-1' },
    });
    expect(tx.classSession.createMany).toHaveBeenCalledWith({
      data: [
        {
          offeringId: 'offering-1',
          weekday: Weekday.MONDAY,
          startMin: 540,
          endMin: 600,
          classroom: 'A-1',
        },
      ],
    });

    expect(tx.courseOffering.updateMany).toHaveBeenCalledWith({
      where: {
        subject: { planId: 'plan-1' },
        isActive: true,
        id: { notIn: ['offering-1', 'offering-2'] },
      },
      data: { isActive: false },
    });
  });

  it('runs inside a transaction with an explicit timeout', async () => {
    await service.persist('a', [normalized('MAT101')]);

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 30_000,
      maxWait: 5_000,
    });
  });
});

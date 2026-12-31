import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ProgressService } from './progress.service.js';

describe('ProgressService', () => {
  const prisma = {
    subject: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    approvedSubject: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let service: ProgressService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ProgressService(prisma as unknown as PrismaService);
  });

  describe('listSubjects', () => {
    it('projects approvals and sorts the grid by clave', async () => {
      prisma.subject.findMany.mockResolvedValue([
        { id: 'subject-2', code: 'MAT102', name: 'Álgebra', credits: null },
        { id: 'subject-1', code: 'MAT101', name: 'Cálculo', credits: 4 },
      ]);
      prisma.approvedSubject.findMany.mockResolvedValue([
        { subjectId: 'subject-2' },
      ]);

      await expect(service.listSubjects(' a ', 'user-1')).resolves.toEqual({
        plan: 'a',
        subjects: [
          {
            subjectId: 'subject-1',
            clave: 'MAT101',
            materia: 'Cálculo',
            creditos: 4,
            approved: false,
          },
          {
            subjectId: 'subject-2',
            clave: 'MAT102',
            materia: 'Álgebra',
            creditos: null,
            approved: true,
          },
        ],
      });

      expect(prisma.subject.findMany).toHaveBeenCalledWith({
        where: { plan: { code: 'a' }, offerings: { some: { isActive: true } } },
        select: { id: true, code: true, name: true, credits: true },
        orderBy: { code: 'asc' },
      });
    });

    it('keeps a deterministic order by clave with mixed approval states', async () => {
      prisma.subject.findMany.mockResolvedValue([
        { id: 'subject-c', code: 'MAT203', name: 'Ecuaciones', credits: 3 },
        { id: 'subject-a', code: 'MAT101', name: 'Cálculo', credits: 4 },
        { id: 'subject-b', code: 'MAT102', name: 'Álgebra', credits: 3 },
      ]);
      prisma.approvedSubject.findMany.mockResolvedValue([
        { subjectId: 'subject-c' },
      ]);

      const result = await service.listSubjects('a', 'user-1');

      expect(
        result.subjects.map((subject) => [subject.clave, subject.approved]),
      ).toEqual([
        ['MAT101', false],
        ['MAT102', false],
        ['MAT203', true],
      ]);
    });

    it('returns an empty grid for a plan without subjects', async () => {
      prisma.subject.findMany.mockResolvedValue([]);
      prisma.approvedSubject.findMany.mockResolvedValue([]);

      await expect(service.listSubjects('b', 'user-1')).resolves.toEqual({
        plan: 'b',
        subjects: [],
      });
    });

    it('always filters the approvals by the authenticated user', async () => {
      prisma.subject.findMany.mockResolvedValue([]);
      prisma.approvedSubject.findMany.mockResolvedValue([]);

      await service.listSubjects('a', 'user-1');

      expect(prisma.approvedSubject.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        select: { subjectId: true },
      });
    });
  });

  describe('setApproval', () => {
    beforeEach(() => {
      prisma.subject.findFirst.mockResolvedValue({ id: 'subject-1' });
    });

    it('marks a subject with an idempotent upsert', async () => {
      await expect(
        service.setApproval('subject-1', 'user-1', true, 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1', approved: true });
      await expect(
        service.setApproval('subject-1', 'user-1', true, 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1', approved: true });

      expect(prisma.approvedSubject.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.approvedSubject.upsert).toHaveBeenCalledWith({
        where: {
          userId_subjectId: { userId: 'user-1', subjectId: 'subject-1' },
        },
        create: { userId: 'user-1', subjectId: 'subject-1' },
        update: {},
      });
    });

    it('unmarks a subject with an idempotent deleteMany', async () => {
      await expect(
        service.setApproval('subject-1', 'user-1', false, 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1', approved: false });
      await expect(
        service.setApproval('subject-1', 'user-1', false, 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1', approved: false });

      expect(prisma.approvedSubject.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.approvedSubject.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', subjectId: 'subject-1' },
      });
      expect(prisma.approvedSubject.upsert).not.toHaveBeenCalled();
    });

    it('rejects an unknown subject without writing anything', async () => {
      prisma.subject.findFirst.mockResolvedValue(null);

      await expect(
        service.setApproval('missing', 'user-1', true, 'a'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.approvedSubject.upsert).not.toHaveBeenCalled();
      expect(prisma.approvedSubject.deleteMany).not.toHaveBeenCalled();
    });

    it('checks the subject id before writing', async () => {
      await service.setApproval('subject-1', 'user-1', false, 'a');

      expect(prisma.subject.findFirst).toHaveBeenCalledWith({
        where: { id: 'subject-1', plan: { code: 'a' } },
        select: { id: true },
      });
    });
  });
});

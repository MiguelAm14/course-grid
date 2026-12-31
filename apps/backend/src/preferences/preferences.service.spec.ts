import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PreferencesService } from './preferences.service.js';

describe('PreferencesService', () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    subject: {
      findFirst: vi.fn(),
    },
    professor: {
      findUnique: vi.fn(),
    },
    subjectSelection: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    professorExclusion: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let service: PreferencesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PreferencesService(prisma as unknown as PrismaService);
  });

  describe('getPreferences', () => {
    it('projects selections, grouped exclusions and the hour range', async () => {
      prisma.user.findUnique.mockResolvedValue({
        earliestStartMin: null,
        latestEndMin: 900,
      });
      prisma.subjectSelection.findMany.mockResolvedValue([
        {
          subject: {
            id: 'subject-2',
            code: 'MAT102',
            name: 'Álgebra',
            credits: 3,
          },
        },
        {
          subject: {
            id: 'subject-1',
            code: 'MAT101',
            name: 'Cálculo',
            credits: 4,
          },
        },
      ]);
      prisma.professorExclusion.findMany.mockResolvedValue([
        {
          subjectId: 'subject-1',
          subject: { code: 'MAT101' },
          professor: { id: 'professor-2', name: 'Beto' },
        },
        {
          subjectId: 'subject-1',
          subject: { code: 'MAT101' },
          professor: { id: 'professor-1', name: 'Ana' },
        },
      ]);

      await expect(service.getPreferences('user-1', 'a')).resolves.toEqual({
        selectedSubjects: [
          {
            subjectId: 'subject-1',
            clave: 'MAT101',
            materia: 'Cálculo',
            creditos: 4,
          },
          {
            subjectId: 'subject-2',
            clave: 'MAT102',
            materia: 'Álgebra',
            creditos: 3,
          },
        ],
        exclusions: [
          {
            subjectId: 'subject-1',
            profesores: [
              { professorId: 'professor-1', nombre: 'Ana' },
              { professorId: 'professor-2', nombre: 'Beto' },
            ],
          },
        ],
        hours: { desde: null, hasta: '15:00' },
      });
    });

    it('formats a range with both limits', async () => {
      prisma.user.findUnique.mockResolvedValue({
        earliestStartMin: 420,
        latestEndMin: 840,
      });
      prisma.subjectSelection.findMany.mockResolvedValue([]);
      prisma.professorExclusion.findMany.mockResolvedValue([]);

      const response = await service.getPreferences('user-1', 'a');

      expect(response.hours).toEqual({ desde: '07:00', hasta: '14:00' });
    });

    it('filters every query by the authenticated user and the career', async () => {
      prisma.user.findUnique.mockResolvedValue({
        earliestStartMin: null,
        latestEndMin: null,
      });
      prisma.subjectSelection.findMany.mockResolvedValue([]);
      prisma.professorExclusion.findMany.mockResolvedValue([]);

      await service.getPreferences('user-1', 'a');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        select: { earliestStartMin: true, latestEndMin: true },
      });
      expect(prisma.subjectSelection.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', subject: { plan: { code: 'a' } } },
        select: {
          subject: {
            select: { id: true, code: true, name: true, credits: true },
          },
        },
      });
      expect(prisma.professorExclusion.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', subject: { plan: { code: 'a' } } },
        select: {
          subjectId: true,
          subject: { select: { code: true } },
          professor: { select: { id: true, name: true } },
        },
      });
    });

    it('returns an empty configuration with no hour range', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.subjectSelection.findMany.mockResolvedValue([]);
      prisma.professorExclusion.findMany.mockResolvedValue([]);

      await expect(service.getPreferences('user-1', 'a')).resolves.toEqual({
        selectedSubjects: [],
        exclusions: [],
        hours: { desde: null, hasta: null },
      });
    });
  });

  describe('addSelection', () => {
    beforeEach(() => {
      prisma.subject.findFirst.mockResolvedValue({ id: 'subject-1' });
      prisma.subjectSelection.upsert.mockResolvedValue({});
    });

    it('adds a subject with an idempotent upsert', async () => {
      await expect(
        service.addSelection('subject-1', 'user-1', 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1' });
      await expect(
        service.addSelection('subject-1', 'user-1', 'a'),
      ).resolves.toEqual({ subjectId: 'subject-1' });

      expect(prisma.subjectSelection.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.subjectSelection.upsert).toHaveBeenCalledWith({
        where: {
          userId_subjectId: { userId: 'user-1', subjectId: 'subject-1' },
        },
        create: { userId: 'user-1', subjectId: 'subject-1' },
        update: {},
      });
    });

    it('rejects an unknown subject without writing', async () => {
      prisma.subject.findFirst.mockResolvedValue(null);

      await expect(
        service.addSelection('missing', 'user-1', 'a'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.subjectSelection.upsert).not.toHaveBeenCalled();
    });
  });

  describe('removeSelection', () => {
    it('removes a subject with an idempotent deleteMany', async () => {
      prisma.subjectSelection.deleteMany.mockResolvedValue({ count: 1 });

      await expect(
        service.removeSelection('subject-1', 'user-1'),
      ).resolves.toBeUndefined();
      await expect(
        service.removeSelection('subject-1', 'user-1'),
      ).resolves.toBeUndefined();

      expect(prisma.subjectSelection.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.subjectSelection.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', subjectId: 'subject-1' },
      });
    });
  });

  describe('addExclusion', () => {
    beforeEach(() => {
      prisma.subject.findFirst.mockResolvedValue({ id: 'subject-1' });
      prisma.professor.findUnique.mockResolvedValue({ id: 'professor-1' });
      prisma.professorExclusion.upsert.mockResolvedValue({});
    });

    it('excludes a professor with an idempotent upsert', async () => {
      await expect(
        service.addExclusion('subject-1', 'professor-1', 'user-1', 'a'),
      ).resolves.toEqual({
        subjectId: 'subject-1',
        professorId: 'professor-1',
      });
      await expect(
        service.addExclusion('subject-1', 'professor-1', 'user-1', 'a'),
      ).resolves.toEqual({
        subjectId: 'subject-1',
        professorId: 'professor-1',
      });

      expect(prisma.professorExclusion.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.professorExclusion.upsert).toHaveBeenCalledWith({
        where: {
          userId_subjectId_professorId: {
            userId: 'user-1',
            subjectId: 'subject-1',
            professorId: 'professor-1',
          },
        },
        create: {
          userId: 'user-1',
          subjectId: 'subject-1',
          professorId: 'professor-1',
        },
        update: {},
      });
    });

    it('rejects an unknown subject without writing', async () => {
      prisma.subject.findFirst.mockResolvedValue(null);

      await expect(
        service.addExclusion('missing', 'professor-1', 'user-1', 'a'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.professorExclusion.upsert).not.toHaveBeenCalled();
    });

    it('rejects an unknown professor without writing', async () => {
      prisma.professor.findUnique.mockResolvedValue(null);

      await expect(
        service.addExclusion('subject-1', 'missing', 'user-1', 'a'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.professorExclusion.upsert).not.toHaveBeenCalled();
    });
  });

  describe('removeExclusion', () => {
    it('reenables a professor with an idempotent deleteMany', async () => {
      prisma.professorExclusion.deleteMany.mockResolvedValue({ count: 1 });

      await expect(
        service.removeExclusion('subject-1', 'professor-1', 'user-1'),
      ).resolves.toBeUndefined();
      await expect(
        service.removeExclusion('subject-1', 'professor-1', 'user-1'),
      ).resolves.toBeUndefined();

      expect(prisma.professorExclusion.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.professorExclusion.deleteMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          subjectId: 'subject-1',
          professorId: 'professor-1',
        },
      });
    });
  });

  describe('setHours', () => {
    it('stores the range in minutes and returns it as HH:MM', async () => {
      prisma.user.update.mockResolvedValue({
        earliestStartMin: 420,
        latestEndMin: 870,
      });

      await expect(
        service.setHours('user-1', {
          earliestStartMin: 420,
          latestEndMin: 870,
        }),
      ).resolves.toEqual({ desde: '07:00', hasta: '14:30' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { earliestStartMin: 420, latestEndMin: 870 },
        select: { earliestStartMin: true, latestEndMin: true },
      });
    });
  });
});

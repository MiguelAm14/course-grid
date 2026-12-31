import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Weekday } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CatalogService, formatMinutes } from './catalog.service.js';

describe('formatMinutes', () => {
  it('formats minutes from midnight as HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(65)).toBe('01:05');
    expect(formatMinutes(540)).toBe('09:00');
    expect(formatMinutes(1440)).toBe('24:00');
  });
});

describe('CatalogService', () => {
  const prisma = {
    academicPlan: { findMany: vi.fn(), findUnique: vi.fn() },
    courseOffering: { count: vi.fn(), findMany: vi.fn() },
    subject: { findMany: vi.fn() },
    scrapeRun: { findMany: vi.fn(), findFirst: vi.fn() },
  };

  let service: CatalogService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CatalogService(prisma as unknown as PrismaService);
  });

  describe('listPlans', () => {
    it('maps counts and the last successful refresh', async () => {
      prisma.academicPlan.findMany.mockResolvedValue([
        { id: 'plan-1', code: 'a', name: 'Plan A', _count: { subjects: 2 } },
        { id: 'plan-2', code: 'b', name: null, _count: { subjects: 0 } },
      ]);
      prisma.courseOffering.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1);
      prisma.scrapeRun.findMany.mockResolvedValue([
        {
          planId: 'plan-1',
          startedAt: new Date('2026-11-01T10:00:00.000Z'),
        },
      ]);

      await expect(service.listPlans()).resolves.toEqual([
        {
          code: 'a',
          name: 'Plan A',
          subjects: 2,
          activeOfferings: 3,
          lastSuccessAt: '2026-11-01T10:00:00.000Z',
        },
        {
          code: 'b',
          name: null,
          subjects: 0,
          activeOfferings: 1,
          lastSuccessAt: null,
        },
      ]);

      expect(prisma.courseOffering.count).toHaveBeenNthCalledWith(1, {
        where: { isActive: true, subject: { planId: 'plan-1' } },
      });
    });

    it('orders the careers by name, unnamed last, then by code', async () => {
      prisma.academicPlan.findMany.mockResolvedValue([]);

      await service.listPlans();

      expect(prisma.academicPlan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ name: { sort: 'asc', nulls: 'last' } }, { code: 'asc' }],
        }),
      );
    });

    it('returns an empty array without extra queries when there are no plans', async () => {
      prisma.academicPlan.findMany.mockResolvedValue([]);

      await expect(service.listPlans()).resolves.toEqual([]);
      expect(prisma.courseOffering.count).not.toHaveBeenCalled();
      expect(prisma.scrapeRun.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getOfferings', () => {
    it('returns only active offerings with formatted sessions', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue({
        id: 'plan-1',
        code: 'a',
      });
      prisma.scrapeRun.findFirst.mockResolvedValue({
        startedAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      prisma.courseOffering.findMany.mockResolvedValue([
        {
          id: 'offering-2',
          section: 'B',
          subject: { code: 'MAT101', name: 'Cálculo', credits: 4 },
          professor: { name: 'Juan Pérez' },
          sessions: [
            {
              weekday: Weekday.WEDNESDAY,
              startMin: 540,
              endMin: 600,
              classroom: 'A-2',
            },
            {
              weekday: Weekday.MONDAY,
              startMin: 540,
              endMin: 600,
              classroom: 'A-1',
            },
          ],
        },
        {
          id: 'offering-1',
          section: 'A',
          subject: { code: 'FIS201', name: 'Física', credits: null },
          professor: { name: 'Ana Gómez' },
          sessions: [
            {
              weekday: Weekday.TUESDAY,
              startMin: 660,
              endMin: 720,
              classroom: 'LAB-1',
            },
          ],
        },
      ]);

      await expect(service.getOfferings(' a ')).resolves.toEqual({
        plan: 'a',
        generatedAt: '2026-11-01T10:00:00.000Z',
        offerings: [
          {
            id: 'offering-1',
            clave: 'FIS201',
            materia: 'Física',
            creditos: null,
            profesor: 'Ana Gómez',
            seccion: 'A',
            horarios: [
              {
                dia: 'Martes',
                horaInicio: '11:00',
                horaFin: '12:00',
                salon: 'LAB-1',
              },
            ],
          },
          {
            id: 'offering-2',
            clave: 'MAT101',
            materia: 'Cálculo',
            creditos: 4,
            profesor: 'Juan Pérez',
            seccion: 'B',
            horarios: [
              {
                dia: 'Lunes',
                horaInicio: '09:00',
                horaFin: '10:00',
                salon: 'A-1',
              },
              {
                dia: 'Miércoles',
                horaInicio: '09:00',
                horaFin: '10:00',
                salon: 'A-2',
              },
            ],
          },
        ],
      });
    });

    it('rejects an unknown plan', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue(null);

      await expect(service.getOfferings('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects a blank plan before querying', async () => {
      await expect(service.getOfferings('  ')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.academicPlan.findUnique).not.toHaveBeenCalled();
    });

    it('uses the current time when the plan has no successful run', async () => {
      prisma.academicPlan.findUnique.mockResolvedValue({
        id: 'plan-1',
        code: 'a',
      });
      prisma.scrapeRun.findFirst.mockResolvedValue(null);
      prisma.courseOffering.findMany.mockResolvedValue([]);

      const result = await service.getOfferings('a');

      expect(result.offerings).toEqual([]);
      expect(Number.isNaN(Date.parse(result.generatedAt))).toBe(false);
    });
  });

  describe('searchSubjects', () => {
    it('filters by plan and query, orders by clave and deduplicates professors', async () => {
      prisma.subject.findMany.mockResolvedValue([
        {
          id: 'subject-2',
          code: 'MAT102',
          name: 'Álgebra',
          credits: 3,
          offerings: [{ professor: { id: 'professor-2', name: 'Beto' } }],
        },
        {
          id: 'subject-1',
          code: 'MAT101',
          name: 'Cálculo',
          credits: 4,
          offerings: [
            { professor: { id: 'professor-1', name: 'Ana' } },
            { professor: { id: 'professor-1', name: 'Ana' } },
            { professor: { id: 'professor-2', name: 'Beto' } },
          ],
        },
      ]);

      await expect(service.searchSubjects(' a ', 'cal')).resolves.toEqual({
        plan: 'a',
        query: 'cal',
        subjects: [
          {
            subjectId: 'subject-1',
            clave: 'MAT101',
            materia: 'Cálculo',
            creditos: 4,
            profesores: [
              { professorId: 'professor-1', nombre: 'Ana' },
              { professorId: 'professor-2', nombre: 'Beto' },
            ],
          },
          {
            subjectId: 'subject-2',
            clave: 'MAT102',
            materia: 'Álgebra',
            creditos: 3,
            profesores: [{ professorId: 'professor-2', nombre: 'Beto' }],
          },
        ],
      });

      expect(prisma.subject.findMany).toHaveBeenCalledWith({
        where: {
          plan: { code: 'a' },
          offerings: { some: { isActive: true } },
          OR: [
            { code: { contains: 'cal', mode: 'insensitive' } },
            { name: { contains: 'cal', mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          code: true,
          name: true,
          credits: true,
          offerings: {
            where: { isActive: true },
            select: { professor: { select: { id: true, name: true } } },
          },
        },
        orderBy: { code: 'asc' },
      });
    });

    it('lists every subject of the plan when the query is empty', async () => {
      prisma.subject.findMany.mockResolvedValue([]);

      await expect(service.searchSubjects('a', '  ')).resolves.toEqual({
        plan: 'a',
        query: '',
        subjects: [],
      });

      expect(prisma.subject.findMany).toHaveBeenCalledWith({
        where: { plan: { code: 'a' }, offerings: { some: { isActive: true } } },
        select: expect.objectContaining({
          id: true,
          code: true,
          name: true,
          credits: true,
        }),
        orderBy: { code: 'asc' },
      });
    });

    it('rejects a blank plan before querying', async () => {
      await expect(service.searchSubjects('  ', 'cal')).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(prisma.subject.findMany).not.toHaveBeenCalled();
    });
  });
});

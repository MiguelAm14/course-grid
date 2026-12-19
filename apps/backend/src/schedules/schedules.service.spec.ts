import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferencesResponse } from '@course-grid/shared';
import type { PreferencesService } from '../preferences/preferences.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SchedulesService } from './schedules.service.js';

const basePreferences: PreferencesResponse = {
  selectedSubjects: [
    {
      subjectId: 'subject-1',
      clave: 'MAT101',
      materia: 'Cálculo',
      creditos: 4,
    },
    {
      subjectId: 'subject-2',
      clave: 'FIS201',
      materia: 'Física',
      creditos: null,
    },
  ],
  exclusions: [],
  hours: { desde: null, hasta: null },
  shift: 'ANY',
};

const monCalculo = {
  id: 'offering-1',
  subjectId: 'subject-1',
  section: 'A',
  professor: { id: 'professor-1', name: 'Ana' },
  sessions: [
    { weekday: 'MONDAY', startMin: 540, endMin: 600, classroom: 'A-1' },
  ],
};

const tueFisica = {
  id: 'offering-2',
  subjectId: 'subject-2',
  section: 'A',
  professor: { id: 'professor-2', name: 'Beto' },
  sessions: [
    { weekday: 'TUESDAY', startMin: 600, endMin: 660, classroom: 'B-1' },
  ],
};

describe('SchedulesService', () => {
  const prisma = {
    courseOffering: {
      findMany: vi.fn(),
    },
  };
  const preferences = {
    getPreferences: vi.fn(),
  };

  let service: SchedulesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SchedulesService(
      prisma as unknown as PrismaService,
      preferences as unknown as PreferencesService,
    );
  });

  it('projects combinations with formatted sessions', async () => {
    preferences.getPreferences.mockResolvedValue(basePreferences);
    prisma.courseOffering.findMany.mockResolvedValue([monCalculo, tueFisica]);

    await expect(service.generate('user-1')).resolves.toEqual({
      combinations: [
        {
          id: 'offering-2|offering-1',
          sections: [
            {
              offeringId: 'offering-2',
              subjectId: 'subject-2',
              clave: 'FIS201',
              materia: 'Física',
              seccion: 'A',
              profesor: 'Beto',
              horarios: [
                {
                  dia: 'Martes',
                  horaInicio: '10:00',
                  horaFin: '11:00',
                  salon: 'B-1',
                },
              ],
            },
            {
              offeringId: 'offering-1',
              subjectId: 'subject-1',
              clave: 'MAT101',
              materia: 'Cálculo',
              seccion: 'A',
              profesor: 'Ana',
              horarios: [
                {
                  dia: 'Lunes',
                  horaInicio: '09:00',
                  horaFin: '10:00',
                  salon: 'A-1',
                },
              ],
            },
          ],
        },
      ],
      total: 1,
      returned: 1,
      truncated: false,
      emptyReason: null,
      totalWithoutFilters: 1,
      blockingFilters: [],
      ignoredPinnedOfferingIds: [],
    });

    expect(preferences.getPreferences).toHaveBeenCalledWith('user-1');
    expect(prisma.courseOffering.findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        subjectId: { in: ['subject-1', 'subject-2'] },
      },
      select: {
        id: true,
        subjectId: true,
        section: true,
        professor: { select: { id: true, name: true } },
        sessions: {
          select: {
            weekday: true,
            startMin: true,
            endMin: true,
            classroom: true,
          },
        },
      },
      orderBy: [{ section: 'asc' }, { professor: { name: 'asc' } }],
    });
  });

  it('rejects an empty selection before querying the catalog', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [],
    });

    await expect(service.generate('user-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.courseOffering.findMany).not.toHaveBeenCalled();
  });

  it('explains when a selected subject has no active offerings', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [basePreferences.selectedSubjects[0]],
    });
    prisma.courseOffering.findMany.mockResolvedValue([]);

    await expect(service.generate('user-1')).resolves.toEqual({
      combinations: [],
      total: 0,
      returned: 0,
      truncated: false,
      emptyReason: 'No hay ofertas activas para: MAT101.',
      totalWithoutFilters: 0,
      blockingFilters: [],
      ignoredPinnedOfferingIds: [],
    });
  });

  it('explains when the hour range leaves a subject without sections', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [basePreferences.selectedSubjects[0]],
      hours: { desde: '12:00', hasta: null },
    });
    prisma.courseOffering.findMany.mockResolvedValue([monCalculo]);

    const response = await service.generate('user-1');

    expect(response.combinations).toEqual([]);
    expect(response.emptyReason).toContain('MAT101');
    expect(response.emptyReason).toContain('rango de horas');
    expect(response.totalWithoutFilters).toBe(1);
  });

  it('explains when professor exclusions leave a subject without sections', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [basePreferences.selectedSubjects[0]],
      exclusions: [
        {
          subjectId: 'subject-1',
          profesores: [{ professorId: 'professor-1', nombre: 'Ana' }],
        },
      ],
    });
    prisma.courseOffering.findMany.mockResolvedValue([monCalculo]);

    const response = await service.generate('user-1');

    expect(response.emptyReason).toContain('exclusiones');
    expect(response.totalWithoutFilters).toBe(0);
  });

  it('explains when no combination is free of overlaps', async () => {
    preferences.getPreferences.mockResolvedValue(basePreferences);
    prisma.courseOffering.findMany.mockResolvedValue([
      monCalculo,
      {
        ...tueFisica,
        sessions: [
          {
            weekday: 'MONDAY',
            startMin: 570,
            endMin: 630,
            classroom: 'B-1',
          },
        ],
      },
    ]);

    const response = await service.generate('user-1');

    expect(response.combinations).toEqual([]);
    expect(response.total).toBe(0);
    expect(response.emptyReason).toContain('demasiado estrictas');
  });

  it('limits the response and reports the full total', async () => {
    preferences.getPreferences.mockResolvedValue(basePreferences);
    prisma.courseOffering.findMany.mockResolvedValue([
      monCalculo,
      { ...monCalculo, id: 'offering-3', section: 'B' },
      tueFisica,
      { ...tueFisica, id: 'offering-4', section: 'B' },
    ]);

    const response = await service.generate('user-1', { limit: 2 });

    expect(response.total).toBe(4);
    expect(response.returned).toBe(2);
    expect(response.truncated).toBe(true);
    expect(response.combinations).toHaveLength(2);
    expect(response.emptyReason).toBeNull();
  });

  it('ignores offerings with invalid or empty sessions', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [basePreferences.selectedSubjects[0]],
    });
    prisma.courseOffering.findMany.mockResolvedValue([
      {
        ...monCalculo,
        sessions: [
          { weekday: 'MONDAY', startMin: 600, endMin: 600, classroom: 'A-1' },
        ],
      },
    ]);

    await expect(service.generate('user-1')).resolves.toEqual({
      combinations: [],
      total: 0,
      returned: 0,
      truncated: false,
      emptyReason: 'No hay ofertas activas para: MAT101.',
      totalWithoutFilters: 0,
      blockingFilters: [],
      ignoredPinnedOfferingIds: [],
    });
  });

  describe('hour range', () => {
    const lateFisica = {
      ...tueFisica,
      id: 'offering-5',
      section: 'B',
      sessions: [
        { weekday: 'TUESDAY', startMin: 780, endMin: 840, classroom: 'B-2' },
      ],
    };

    it('keeps only sections inside the stored range', async () => {
      preferences.getPreferences.mockResolvedValue({
        ...basePreferences,
        hours: { desde: null, hasta: '12:00' },
      });
      prisma.courseOffering.findMany.mockResolvedValue([
        monCalculo,
        tueFisica,
        lateFisica,
      ]);

      const response = await service.generate('user-1');

      expect(response.total).toBe(1);
      expect(
        response.combinations[0].sections.map((item) => item.offeringId),
      ).toEqual(['offering-2', 'offering-1']);
      expect(response.totalWithoutFilters).toBe(2);
    });

    it('reports the same total with and without filters when there is no range', async () => {
      preferences.getPreferences.mockResolvedValue(basePreferences);
      prisma.courseOffering.findMany.mockResolvedValue([
        monCalculo,
        tueFisica,
        lateFisica,
      ]);

      const response = await service.generate('user-1');

      expect(response.total).toBe(2);
      expect(response.totalWithoutFilters).toBe(2);
    });
  });

  describe('sort', () => {
    // Section A of Física is the late one, so the engine order puts it first.
    const fisicaLate = {
      ...tueFisica,
      id: 'offering-5',
      section: 'A',
      sessions: [
        { weekday: 'TUESDAY', startMin: 780, endMin: 840, classroom: 'B-2' },
      ],
    };
    const fisicaEarly = { ...tueFisica, section: 'B' };

    beforeEach(() => {
      preferences.getPreferences.mockResolvedValue(basePreferences);
      prisma.courseOffering.findMany.mockResolvedValue([
        monCalculo,
        fisicaEarly,
        fisicaLate,
      ]);
    });

    const ids = (response: { combinations: Array<{ id: string }> }) =>
      response.combinations.map((combination) => combination.id);

    it('keeps the engine order with no sort (SC-005)', async () => {
      const response = await service.generate('user-1');

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('orders every combination before applying the limit (FR-008)', async () => {
      const response = await service.generate('user-1', {
        sort: 'EARLIEST_EXIT',
        limit: 1,
      });

      expect(response.total).toBe(2);
      expect(response.returned).toBe(1);
      expect(response.truncated).toBe(true);
      expect(ids(response)).toEqual(['offering-2|offering-1']);
    });

    it('treats a null sort as no sort', async () => {
      const response = await service.generate('user-1', { sort: null });

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('keeps the engine order on ties', async () => {
      const response = await service.generate('user-1', {
        sort: 'LEAST_FREE',
      });

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('does not change the total', async () => {
      const response = await service.generate('user-1', {
        sort: 'EARLIEST_EXIT',
      });

      expect(response.total).toBe(2);
    });
  });
});

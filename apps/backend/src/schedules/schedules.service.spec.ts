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

    await expect(service.generate('user-1', 'a')).resolves.toEqual({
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
              professorId: 'professor-2',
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
              professorId: 'professor-1',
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
          overlaps: [],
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

    expect(preferences.getPreferences).toHaveBeenCalledWith('user-1', 'a');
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

    await expect(service.generate('user-1', 'a')).rejects.toBeInstanceOf(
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

    await expect(service.generate('user-1', 'a')).resolves.toEqual({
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

    const response = await service.generate('user-1', 'a');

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

    const response = await service.generate('user-1', 'a');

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

    const response = await service.generate('user-1', 'a');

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

    const response = await service.generate('user-1', 'a', { limit: 2 });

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

    await expect(service.generate('user-1', 'a')).resolves.toEqual({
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

      const response = await service.generate('user-1', 'a');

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

      const response = await service.generate('user-1', 'a');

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
      const response = await service.generate('user-1', 'a');

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('orders every combination before applying the limit (FR-008)', async () => {
      const response = await service.generate('user-1', 'a', {
        sort: 'EARLIEST_EXIT',
        limit: 1,
      });

      expect(response.total).toBe(2);
      expect(response.returned).toBe(1);
      expect(response.truncated).toBe(true);
      expect(ids(response)).toEqual(['offering-2|offering-1']);
    });

    it('treats a null sort as no sort', async () => {
      const response = await service.generate('user-1', 'a', { sort: null });

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('keeps the engine order on ties', async () => {
      const response = await service.generate('user-1', 'a', {
        sort: 'LEAST_FREE',
      });

      expect(ids(response)).toEqual([
        'offering-5|offering-1',
        'offering-2|offering-1',
      ]);
    });

    it('does not change the total', async () => {
      const response = await service.generate('user-1', 'a', {
        sort: 'EARLIEST_EXIT',
      });

      expect(response.total).toBe(2);
    });
  });

  describe('panel filters', () => {
    const ALL = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
    // Cálculo: A on Monday 09:00, B on Monday 15:00.
    const calculoLate = {
      ...monCalculo,
      id: 'offering-3',
      section: 'B',
      sessions: [
        { weekday: 'MONDAY', startMin: 900, endMin: 960, classroom: 'A-2' },
      ],
    };
    // Física: A on Tuesday 10:00, B on Monday 10:00 (right after Cálculo A).
    const fisicaMonday = {
      ...tueFisica,
      id: 'offering-4',
      section: 'B',
      sessions: [
        { weekday: 'MONDAY', startMin: 600, endMin: 660, classroom: 'B-2' },
      ],
    };

    beforeEach(() => {
      preferences.getPreferences.mockResolvedValue(basePreferences);
      prisma.courseOffering.findMany.mockResolvedValue([
        monCalculo,
        calculoLate,
        tueFisica,
        fisicaMonday,
      ]);
    });

    it('keeps only combinations without a gap for «sin huecos»', async () => {
      const response = await service.generate('user-1', 'a', {
        maxFreeMinutes: 0,
      });

      // Física A is on Tuesday, so it leaves no gap with either Cálculo.
      // Física B (Monday 10:00) is consecutive to Cálculo A but leaves a long
      // gap before Cálculo B.
      expect(response.combinations.map((item) => item.id)).toEqual([
        'offering-2|offering-1',
        'offering-2|offering-3',
        'offering-4|offering-1',
      ]);
      expect(response.total).toBe(3);
      expect(response.totalWithoutFilters).toBe(4);
    });

    it('drops the options that touch a blocked time', async () => {
      const response = await service.generate('user-1', 'a', {
        blockedTimes: [{ startMin: 900, endMin: 960, weekdays: ALL }],
      });

      expect(response.total).toBe(2);
      expect(
        response.combinations.every((combination) =>
          combination.sections.every(
            (section) => section.offeringId !== 'offering-3',
          ),
        ),
      ).toBe(true);
      expect(response.totalWithoutFilters).toBe(4);
    });

    it('does not change the result when a blocked time touches nothing', async () => {
      const response = await service.generate('user-1', 'a', {
        blockedTimes: [{ startMin: 1200, endMin: 1260, weekdays: ALL }],
      });

      expect(response.total).toBe(4);
      expect(response.totalWithoutFilters).toBe(4);
    });

    it('drops a subject from the generation without touching the selection', async () => {
      const response = await service.generate('user-1', 'a', {
        droppedSubjectIds: ['subject-2'],
      });

      expect(response.total).toBe(2);
      expect(
        response.combinations.every(
          (combination) => combination.sections.length === 1,
        ),
      ).toBe(true);
      expect(response.totalWithoutFilters).toBe(2);
    });

    it('ignores a dropped id that is not in the selection', async () => {
      const response = await service.generate('user-1', 'a', {
        droppedSubjectIds: ['subject-99'],
      });

      expect(response.total).toBe(4);
    });

    it('explains that no subject is left when every one is dropped', async () => {
      const response = await service.generate('user-1', 'a', {
        droppedSubjectIds: ['subject-1', 'subject-2'],
      });

      expect(response.total).toBe(0);
      expect(response.emptyReason).toContain('No queda ninguna materia');
      expect(response.blockingFilters).toEqual([]);
    });

    it('pins a group and keeps only that one for its subject', async () => {
      const response = await service.generate('user-1', 'a', {
        pinnedOfferingIds: ['offering-3'],
      });

      expect(response.total).toBe(2);
      expect(
        response.combinations.every((combination) =>
          combination.sections.some(
            (section) => section.offeringId === 'offering-3',
          ),
        ),
      ).toBe(true);
      expect(response.totalWithoutFilters).toBe(4);
      expect(response.ignoredPinnedOfferingIds).toEqual([]);
    });

    it('reports a pinned group that is not active and ignores it', async () => {
      const response = await service.generate('user-1', 'a', {
        pinnedOfferingIds: ['offering-gone'],
      });

      expect(response.total).toBe(4);
      expect(response.ignoredPinnedOfferingIds).toEqual(['offering-gone']);
    });

    it('ignores, without a warning, the pin of a dropped subject', async () => {
      const response = await service.generate('user-1', 'a', {
        droppedSubjectIds: ['subject-2'],
        pinnedOfferingIds: ['offering-4'],
      });

      expect(response.total).toBe(2);
      expect(response.ignoredPinnedOfferingIds).toEqual([]);
    });

    it('reports the ignored pins even when nothing is left', async () => {
      const response = await service.generate('user-1', 'a', {
        droppedSubjectIds: ['subject-1', 'subject-2'],
        pinnedOfferingIds: ['offering-gone'],
      });

      expect(response.ignoredPinnedOfferingIds).toEqual(['offering-gone']);
    });

    it('names the filters that leave zero options and how many there would be', async () => {
      const response = await service.generate('user-1', 'a', {
        maxFreeMinutes: 0,
        pinnedOfferingIds: ['offering-3', 'offering-4'],
      });

      // Cálculo B (15:00) + Física B (Monday 10:00) leaves a gap.
      expect(response.total).toBe(0);
      expect(response.totalWithoutFilters).toBe(4);
      expect(response.emptyReason).toContain('filtros');
      expect(response.blockingFilters).toEqual([
        { kind: 'MAX_FREE', index: null, offeringId: null, totalWithout: 1 },
        {
          kind: 'PINNED',
          index: null,
          offeringId: 'offering-3',
          totalWithout: 1,
        },
        {
          kind: 'PINNED',
          index: null,
          offeringId: 'offering-4',
          totalWithout: 1,
        },
      ]);
    });

    it('names the hour range as the cause when it empties a subject', async () => {
      preferences.getPreferences.mockResolvedValue({
        ...basePreferences,
        hours: { desde: '16:00', hasta: null },
      });

      const response = await service.generate('user-1', 'a');

      expect(response.total).toBe(0);
      expect(response.emptyReason).toContain('rango de horas');
      expect(response.totalWithoutFilters).toBe(4);
      expect(response.blockingFilters).toEqual([
        { kind: 'HOURS_FROM', index: null, offeringId: null, totalWithout: 4 },
      ]);
    });

    it('names a blocked time by its position', async () => {
      const response = await service.generate('user-1', 'a', {
        blockedTimes: [
          { startMin: 1200, endMin: 1260, weekdays: ALL },
          { startMin: 540, endMin: 1080, weekdays: ALL },
        ],
      });

      expect(response.total).toBe(0);
      expect(response.blockingFilters).toEqual([
        { kind: 'BLOCKED_TIME', index: 1, offeringId: null, totalWithout: 4 },
      ]);
    });

    it('does not blame any filter when the base has no options', async () => {
      prisma.courseOffering.findMany.mockResolvedValue([
        monCalculo,
        {
          ...tueFisica,
          sessions: [
            { weekday: 'MONDAY', startMin: 570, endMin: 630, classroom: 'B-1' },
          ],
        },
      ]);

      const response = await service.generate('user-1', 'a', {
        maxFreeMinutes: 0,
      });

      expect(response.total).toBe(0);
      expect(response.totalWithoutFilters).toBe(0);
      expect(response.emptyReason).toContain('demasiado estrictas');
      expect(response.blockingFilters).toEqual([]);
    });

    it('fills no blocking filters when there are options', async () => {
      const response = await service.generate('user-1', 'a', {
        maxFreeMinutes: 0,
      });

      expect(response.blockingFilters).toEqual([]);
    });
  });

  describe('overlap in the extra hour', () => {
    // Cálculo: Friday 12:00-14:00 (a long session). Física: Friday 13:00-14:00.
    const calculoLong = {
      ...monCalculo,
      sessions: [
        { weekday: 'FRIDAY', startMin: 720, endMin: 840, classroom: 'A-1' },
      ],
    };
    const fisicaExtraHour = {
      ...tueFisica,
      id: 'offering-6',
      section: 'B',
      sessions: [
        { weekday: 'FRIDAY', startMin: 780, endMin: 840, classroom: 'B-1' },
      ],
    };

    beforeEach(() => {
      preferences.getPreferences.mockResolvedValue(basePreferences);
      prisma.courseOffering.findMany.mockResolvedValue([
        calculoLong,
        fisicaExtraHour,
      ]);
    });

    it('never allows an overlap unless the student marks the subject', async () => {
      const response = await service.generate('user-1', 'a');

      expect(response.total).toBe(0);
      expect(response.emptyReason).toContain('demasiado estrictas');
    });

    it('treats an empty list of marked subjects as no marks', async () => {
      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: [],
      });

      expect(response.total).toBe(0);
    });

    it('allows the class in the extra hour and reports the lost time', async () => {
      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: ['subject-1'],
      });

      expect(response.total).toBe(1);
      expect(response.combinations[0].overlaps).toEqual([
        {
          subjectId: 'subject-1',
          materia: 'Cálculo',
          otherSubjectId: 'subject-2',
          dia: 'Viernes',
          horaInicio: '13:00',
          horaFin: '14:00',
          minutos: 60,
        },
      ]);
    });

    it('leaves overlaps empty for a combination that needs none', async () => {
      prisma.courseOffering.findMany.mockResolvedValue([
        calculoLong,
        fisicaExtraHour,
        tueFisica,
      ]);

      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: ['subject-1'],
      });

      expect(response.total).toBe(2);
      expect(
        response.combinations.map((combination) => combination.overlaps.length),
      ).toEqual([0, 1]);
    });

    it('ignores a marked subject that is not part of the generation', async () => {
      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: ['subject-1'],
        droppedSubjectIds: ['subject-1'],
      });

      expect(
        response.combinations.every((item) => item.overlaps.length === 0),
      ).toBe(true);
    });

    it('does not use the overlap when the other subject is the marked one', async () => {
      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: ['subject-2'],
      });

      // Física's class is a single hour and Cálculo is not marked: no overlap.
      expect(response.total).toBe(0);
    });

    it('counts the options without panel filters with the overlap allowed', async () => {
      const response = await service.generate('user-1', 'a', {
        overlapSubjectIds: ['subject-1'],
        maxFreeMinutes: 0,
        blockedTimes: [{ startMin: 780, endMin: 840, weekdays: ['FRIDAY'] }],
      });

      expect(response.total).toBe(0);
      expect(response.totalWithoutFilters).toBe(1);
      expect(response.blockingFilters.map((item) => item.kind)).toContain(
        'BLOCKED_TIME',
      );
    });
  });
});

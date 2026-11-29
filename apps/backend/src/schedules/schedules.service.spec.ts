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

  it.each([0, -1, 1.5, Number.NaN])(
    'rejects an invalid limit (%s)',
    async (limit) => {
      await expect(service.generate('user-1', limit)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(preferences.getPreferences).not.toHaveBeenCalled();
    },
  );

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
    });
  });

  it('explains when filters leave a subject without sections', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...basePreferences,
      selectedSubjects: [basePreferences.selectedSubjects[0]],
      shift: 'AFTERNOON',
    });
    prisma.courseOffering.findMany.mockResolvedValue([monCalculo]);

    const response = await service.generate('user-1');

    expect(response.combinations).toEqual([]);
    expect(response.emptyReason).toContain('MAT101');
    expect(response.emptyReason).toContain('turno');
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

    const response = await service.generate('user-1', 2);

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
    });
  });
});

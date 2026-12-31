import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SavedSchedulesService } from './saved-schedules.service.js';

const OFFERING_A = '11111111-1111-4111-8111-111111111111';
const OFFERING_B = '22222222-2222-4222-8222-222222222222';
const SUBJECT_A = '33333333-3333-4333-8333-333333333333';
const SUBJECT_B = '44444444-4444-4444-8444-444444444444';
const SCHEDULE_ID = '55555555-5555-4555-8555-555555555555';

const savedSchedule = {
  id: SCHEDULE_ID,
  name: 'Opción A',
  createdAt: new Date('2026-11-29T12:00:00.000Z'),
  items: [
    {
      offering: {
        id: OFFERING_B,
        section: 'B',
        isActive: true,
        subject: { id: SUBJECT_B, code: 'FIS201', name: 'Física' },
        professor: { name: 'Beto' },
        sessions: [
          {
            weekday: 'TUESDAY',
            startMin: 600,
            endMin: 660,
            classroom: 'B-1',
          },
        ],
      },
    },
    {
      offering: {
        id: OFFERING_A,
        section: 'A',
        isActive: true,
        subject: { id: SUBJECT_A, code: 'MAT101', name: 'Cálculo' },
        professor: { name: 'Ana' },
        sessions: [
          {
            weekday: 'MONDAY',
            startMin: 540,
            endMin: 600,
            classroom: 'A-1',
          },
        ],
      },
    },
  ],
};

const expectedResponse = {
  id: SCHEDULE_ID,
  name: 'Opción A',
  createdAt: '2026-11-29T12:00:00.000Z',
  sections: [
    {
      offeringId: OFFERING_B,
      subjectId: SUBJECT_B,
      clave: 'FIS201',
      materia: 'Física',
      seccion: 'B',
      profesor: 'Beto',
      horarios: [
        {
          dia: 'Martes',
          horaInicio: '10:00',
          horaFin: '11:00',
          salon: 'B-1',
        },
      ],
      isActive: true,
    },
    {
      offeringId: OFFERING_A,
      subjectId: SUBJECT_A,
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
      isActive: true,
    },
  ],
  overlaps: [],
};

describe('SavedSchedulesService', () => {
  const prisma = {
    courseOffering: {
      findMany: vi.fn(),
    },
    savedSchedule: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let service: SavedSchedulesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SavedSchedulesService(prisma as unknown as PrismaService);
  });

  describe('save', () => {
    beforeEach(() => {
      prisma.courseOffering.findMany.mockResolvedValue([
        { id: OFFERING_A },
        { id: OFFERING_B },
      ]);
      prisma.savedSchedule.findMany.mockResolvedValue([]);
      prisma.savedSchedule.create.mockResolvedValue(savedSchedule);
    });

    it('creates the schedule and items, then projects the response', async () => {
      await expect(
        service.save(
          'user-1',
          {
            name: '  Opción A  ',
            offeringIds: [OFFERING_A, OFFERING_B],
          },
          'a',
        ),
      ).resolves.toEqual(expectedResponse);

      expect(prisma.courseOffering.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: [OFFERING_A, OFFERING_B] },
          subject: { plan: { code: 'a' } },
        },
        select: { id: true },
      });
      expect(prisma.savedSchedule.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        select: {
          id: true,
          items: { select: { offeringId: true } },
        },
      });
      expect(prisma.savedSchedule.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          name: 'Opción A',
          items: {
            createMany: {
              data: [{ offeringId: OFFERING_A }, { offeringId: OFFERING_B }],
            },
          },
        },
        select: expect.any(Object),
      });
    });

    it('rejects a duplicate combination regardless of order', async () => {
      prisma.savedSchedule.findMany.mockResolvedValue([
        {
          id: SCHEDULE_ID,
          items: [{ offeringId: OFFERING_B }, { offeringId: OFFERING_A }],
        },
      ]);

      await expect(
        service.save(
          'user-1',
          {
            name: 'Otra',
            offeringIds: [OFFERING_A, OFFERING_B],
          },
          'a',
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.savedSchedule.create).not.toHaveBeenCalled();
    });

    it('rejects an empty name or offering list', async () => {
      await expect(
        service.save('user-1', { name: '  ', offeringIds: [OFFERING_A] }, 'a'),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.save('user-1', { name: 'Opción', offeringIds: [] }, 'a'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.courseOffering.findMany).not.toHaveBeenCalled();
      expect(prisma.savedSchedule.create).not.toHaveBeenCalled();
    });

    it('rejects a malformed offering id', async () => {
      await expect(
        service.save(
          'user-1',
          {
            name: 'Opción',
            offeringIds: ['not-a-uuid'],
          },
          'a',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.courseOffering.findMany).not.toHaveBeenCalled();
    });

    it('rejects an unknown offering', async () => {
      prisma.courseOffering.findMany.mockResolvedValue([{ id: OFFERING_A }]);

      await expect(
        service.save(
          'user-1',
          {
            name: 'Opción',
            offeringIds: [OFFERING_A, OFFERING_B],
          },
          'a',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.savedSchedule.findMany).not.toHaveBeenCalled();
      expect(prisma.savedSchedule.create).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('maps saved schedules ordered by creation date', async () => {
      prisma.savedSchedule.findMany.mockResolvedValue([savedSchedule]);

      await expect(service.list('user-1', 'a')).resolves.toEqual([
        expectedResponse,
      ]);

      expect(prisma.savedSchedule.findMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          items: {
            some: { offering: { subject: { plan: { code: 'a' } } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        select: expect.any(Object),
      });
    });

    it('keeps inactive sections with isActive false', async () => {
      prisma.savedSchedule.findMany.mockResolvedValue([
        {
          ...savedSchedule,
          items: [
            {
              offering: {
                ...savedSchedule.items[1].offering,
                isActive: false,
              },
            },
          ],
        },
      ]);

      const response = await service.list('user-1', 'a');

      expect(response[0].sections[0]).toMatchObject({
        offeringId: OFFERING_A,
        isActive: false,
      });
    });
  });

  describe('overlaps', () => {
    // Friday 12:00-14:00 of Cálculo, and a Física class from 13:00 to 14:00.
    const withOverlap = {
      ...savedSchedule,
      items: [
        {
          offering: {
            ...savedSchedule.items[1].offering,
            sessions: [
              {
                weekday: 'FRIDAY',
                startMin: 720,
                endMin: 840,
                classroom: 'A-1',
              },
            ],
          },
        },
        {
          offering: {
            ...savedSchedule.items[0].offering,
            sessions: [
              {
                weekday: 'FRIDAY',
                startMin: 780,
                endMin: 840,
                classroom: 'B-1',
              },
            ],
          },
        },
      ],
    };

    it('shows the overlap of a saved schedule, which only the rule can create', async () => {
      prisma.savedSchedule.findMany.mockResolvedValue([withOverlap]);

      const response = await service.list('user-1', 'a');

      expect(response[0].overlaps).toEqual([
        {
          subjectId: SUBJECT_A,
          materia: 'Cálculo',
          otherSubjectId: SUBJECT_B,
          dia: 'Viernes',
          horaInicio: '13:00',
          horaFin: '14:00',
          minutos: 60,
        },
      ]);
    });

    it('has no overlaps when the sessions do not touch', async () => {
      prisma.savedSchedule.findMany.mockResolvedValue([savedSchedule]);

      const response = await service.list('user-1', 'a');

      expect(response[0].overlaps).toEqual([]);
    });

    it('also shows it in the response of a rename', async () => {
      prisma.savedSchedule.updateMany.mockResolvedValue({ count: 1 });
      prisma.savedSchedule.findFirst.mockResolvedValue(withOverlap);

      const response = await service.rename('user-1', SCHEDULE_ID, 'Viernes');

      expect(response.overlaps).toHaveLength(1);
    });
  });

  describe('rename', () => {
    it('trims the name and updates only the name of the owned schedule', async () => {
      prisma.savedSchedule.updateMany.mockResolvedValue({ count: 1 });
      prisma.savedSchedule.findFirst.mockResolvedValue({
        ...savedSchedule,
        name: 'Mañanas',
      });

      await expect(
        service.rename('user-1', SCHEDULE_ID, '  Mañanas  '),
      ).resolves.toEqual({ ...expectedResponse, name: 'Mañanas' });

      expect(prisma.savedSchedule.updateMany).toHaveBeenCalledWith({
        where: { id: SCHEDULE_ID, userId: 'user-1' },
        data: { name: 'Mañanas' },
      });
    });

    it('keeps createdAt and the sections', async () => {
      prisma.savedSchedule.updateMany.mockResolvedValue({ count: 1 });
      prisma.savedSchedule.findFirst.mockResolvedValue(savedSchedule);

      const result = await service.rename('user-1', SCHEDULE_ID, 'Opción A');

      expect(result.createdAt).toBe(expectedResponse.createdAt);
      expect(result.sections).toEqual(expectedResponse.sections);
    });

    it.each(['', '   ', undefined, 42])(
      'rejects an empty or non-text name (%s)',
      async (name) => {
        await expect(
          service.rename('user-1', SCHEDULE_ID, name as unknown as string),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(prisma.savedSchedule.updateMany).not.toHaveBeenCalled();
      },
    );

    it('rejects an unknown or foreign schedule like remove does', async () => {
      prisma.savedSchedule.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.rename('user-1', SCHEDULE_ID, 'Nuevo'),
      ).rejects.toThrow(new NotFoundException('El horario no existe.'));
    });
  });

  describe('remove', () => {
    it('deletes the schedule scoped to the user', async () => {
      prisma.savedSchedule.deleteMany.mockResolvedValue({ count: 1 });

      await expect(
        service.remove('user-1', SCHEDULE_ID),
      ).resolves.toBeUndefined();

      expect(prisma.savedSchedule.deleteMany).toHaveBeenCalledWith({
        where: { id: SCHEDULE_ID, userId: 'user-1' },
      });
    });

    it('rejects an unknown or foreign schedule', async () => {
      prisma.savedSchedule.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        service.remove('user-1', SCHEDULE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

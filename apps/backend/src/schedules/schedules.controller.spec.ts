import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthUser } from '@course-grid/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { GenerateSchedulesDto } from './dto/generate-schedules.dto.js';
import { SchedulesController } from './schedules.controller.js';
import type { SchedulesService } from './schedules.service.js';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: 'a',
  isGuest: false,
};

const response = {
  combinations: [],
  total: 0,
  returned: 0,
  truncated: false,
  emptyReason: 'Sin combinaciones.',
};

describe('SchedulesController', () => {
  const schedules = {
    generate: vi.fn(),
  };

  let controller: SchedulesController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new SchedulesController(
      schedules as unknown as SchedulesService,
    );
  });

  it('protects the route with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      SchedulesController,
    ) as unknown[];

    expect(guards).toContain(JwtAuthGuard);
  });

  it('returns the generation for the authenticated user', async () => {
    schedules.generate.mockResolvedValue(response);

    await expect(controller.generate({ limit: 5 }, user)).resolves.toBe(
      response,
    );
    expect(schedules.generate).toHaveBeenCalledWith(
      'user-1',
      'a',
      expect.objectContaining({ limit: 5, sort: null }),
    );
  });

  it('accepts a missing body', async () => {
    schedules.generate.mockResolvedValue(response);

    await expect(
      controller.generate(undefined as unknown as GenerateSchedulesDto, user),
    ).resolves.toBe(response);
    expect(schedules.generate).toHaveBeenCalledWith('user-1', 'a', {
      limit: undefined,
      sort: null,
      maxFreeMinutes: null,
      blockedTimes: [],
      droppedSubjectIds: [],
      pinnedOfferingIds: [],
      overlapSubjectIds: [],
    });
  });

  it('passes the sort to the service', async () => {
    schedules.generate.mockResolvedValue(response);

    await controller.generate({ sort: 'LEAST_FREE' }, user);

    expect(schedules.generate).toHaveBeenCalledWith(
      'user-1',
      'a',
      expect.objectContaining({ sort: 'LEAST_FREE' }),
    );
  });

  it('passes the panel filters to the service', async () => {
    schedules.generate.mockResolvedValue(response);

    await controller.generate(
      {
        maxFreeMinutes: 0,
        blockedTimes: [{ desde: '14:00', hasta: '15:00', dias: ['Viernes'] }],
        droppedSubjectIds: ['s1'],
        pinnedOfferingIds: ['o1'],
        overlapSubjectIds: ['s2'],
      },
      user,
    );

    expect(schedules.generate).toHaveBeenCalledWith('user-1', 'a', {
      limit: undefined,
      sort: null,
      maxFreeMinutes: 0,
      blockedTimes: [{ startMin: 840, endMin: 900, weekdays: ['FRIDAY'] }],
      droppedSubjectIds: ['s1'],
      pinnedOfferingIds: ['o1'],
      overlapSubjectIds: ['s2'],
    });
  });

  it('rejects invalid panel filters', async () => {
    await expect(
      controller.generate({ maxFreeMinutes: -5 }, user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(schedules.generate).not.toHaveBeenCalled();
  });

  it('rejects an unknown sort', async () => {
    await expect(
      controller.generate({ sort: 'X' as never }, user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(schedules.generate).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.NaN])(
    'rejects an invalid limit (%s)',
    async (limit) => {
      await expect(controller.generate({ limit }, user)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(schedules.generate).not.toHaveBeenCalled();
    },
  );

  it('propagates BadRequestException from the service', async () => {
    schedules.generate.mockRejectedValue(new BadRequestException());

    await expect(controller.generate({}, user)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

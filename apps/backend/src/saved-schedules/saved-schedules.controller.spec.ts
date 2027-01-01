import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthUser } from '@course-grid/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { SaveScheduleDto } from './dto/save-schedule.dto.js';
import { SavedSchedulesController } from './saved-schedules.controller.js';
import type { SavedSchedulesService } from './saved-schedules.service.js';

const SCHEDULE_ID = '55555555-5555-4555-8555-555555555555';
const OFFERING_A = '11111111-1111-4111-8111-111111111111';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: 'a',
  isGuest: false,
};

const response = {
  id: SCHEDULE_ID,
  name: 'Opción A',
  createdAt: '2026-11-29T12:00:00.000Z',
  sections: [],
};

describe('SavedSchedulesController', () => {
  const savedSchedules = {
    save: vi.fn(),
    list: vi.fn(),
    remove: vi.fn(),
    rename: vi.fn(),
  };

  let controller: SavedSchedulesController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new SavedSchedulesController(
      savedSchedules as unknown as SavedSchedulesService,
    );
  });

  it('protects the routes with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      SavedSchedulesController,
    ) as unknown[];

    expect(guards).toContain(JwtAuthGuard);
  });

  it('saves a schedule for the authenticated user', async () => {
    savedSchedules.save.mockResolvedValue(response);

    await expect(
      controller.save({ name: 'Opción A', offeringIds: [OFFERING_A] }, user),
    ).resolves.toBe(response);

    expect(savedSchedules.save).toHaveBeenCalledWith(
      'user-1',
      {
        name: 'Opción A',
        offeringIds: [OFFERING_A],
      },
      'a',
    );
  });

  it.each([
    undefined,
    { name: '  ', offeringIds: [OFFERING_A] },
    { name: 'Opción', offeringIds: [] },
    { name: 'Opción' },
  ])('rejects an invalid body (%#)', async (dto) => {
    await expect(
      controller.save(dto as unknown as SaveScheduleDto, user),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(savedSchedules.save).not.toHaveBeenCalled();
  });

  it('lists the schedules of the authenticated user', async () => {
    savedSchedules.list.mockResolvedValue([response]);

    await expect(controller.list(user)).resolves.toEqual([response]);
    expect(savedSchedules.list).toHaveBeenCalledWith('user-1', 'a');
  });

  it('deletes a schedule with 204', async () => {
    savedSchedules.remove.mockResolvedValue(undefined);

    await expect(controller.remove(SCHEDULE_ID, user)).resolves.toBeUndefined();
    expect(savedSchedules.remove).toHaveBeenCalledWith('user-1', SCHEDULE_ID);
    expect(
      Reflect.getMetadata(
        '__httpCode__',
        SavedSchedulesController.prototype.remove,
      ),
    ).toBe(204);
  });

  it('renames a schedule for the authenticated user', async () => {
    savedSchedules.rename.mockResolvedValue({ ...response, name: 'Mañanas' });

    await expect(
      controller.rename(SCHEDULE_ID, { name: 'Mañanas' }, user),
    ).resolves.toEqual({ ...response, name: 'Mañanas' });
    expect(savedSchedules.rename).toHaveBeenCalledWith(
      'user-1',
      SCHEDULE_ID,
      'Mañanas',
    );
  });

  it('propagates the errors of rename', async () => {
    savedSchedules.rename.mockRejectedValue(new NotFoundException());

    await expect(
      controller.rename(SCHEDULE_ID, { name: 'Nuevo' }, user),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('propagates NotFoundException and ConflictException', async () => {
    savedSchedules.remove.mockRejectedValue(new NotFoundException());
    savedSchedules.save.mockRejectedValue(new ConflictException());

    await expect(controller.remove(SCHEDULE_ID, user)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      controller.save({ name: 'Opción', offeringIds: [OFFERING_A] }, user),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

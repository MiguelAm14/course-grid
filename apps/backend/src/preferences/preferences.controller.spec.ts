import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthUser } from '@course-grid/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { UpdateHoursDto } from './dto/update-hours.dto.js';
import { PreferencesController } from './preferences.controller.js';
import type { PreferencesService } from './preferences.service.js';

const subjectId = '11111111-1111-4111-8111-111111111111';
const professorId = '22222222-2222-4222-8222-222222222222';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: 'a',
  isGuest: false,
};

describe('PreferencesController', () => {
  const preferences = {
    getPreferences: vi.fn(),
    addSelection: vi.fn(),
    removeSelection: vi.fn(),
    addExclusion: vi.fn(),
    removeExclusion: vi.fn(),
    setHours: vi.fn(),
  };

  let controller: PreferencesController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new PreferencesController(
      preferences as unknown as PreferencesService,
    );
  });

  it('protects the routes with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      PreferencesController,
    ) as unknown[];

    expect(guards).toContain(JwtAuthGuard);
  });

  it('returns the preferences of the authenticated user', async () => {
    const response = {
      selectedSubjects: [],
      exclusions: [],
      hours: { desde: null, hasta: null },
    };
    preferences.getPreferences.mockResolvedValue(response);

    await expect(controller.getPreferences(user)).resolves.toBe(response);
    expect(preferences.getPreferences).toHaveBeenCalledWith('user-1', 'a');
  });

  it('adds a subject to the cart', async () => {
    preferences.addSelection.mockResolvedValue({ subjectId });

    await expect(controller.addSelection(subjectId, user)).resolves.toEqual({
      subjectId,
    });
    expect(preferences.addSelection).toHaveBeenCalledWith(
      subjectId,
      'user-1',
      'a',
    );
  });

  it('removes a subject from the cart', async () => {
    preferences.removeSelection.mockResolvedValue(undefined);

    await expect(
      controller.removeSelection(subjectId, user),
    ).resolves.toBeUndefined();
    expect(preferences.removeSelection).toHaveBeenCalledWith(
      subjectId,
      'user-1',
    );
  });

  it('excludes a professor from a subject', async () => {
    preferences.addExclusion.mockResolvedValue({ subjectId, professorId });

    await expect(
      controller.addExclusion(subjectId, professorId, user),
    ).resolves.toEqual({ subjectId, professorId });
    expect(preferences.addExclusion).toHaveBeenCalledWith(
      subjectId,
      professorId,
      'user-1',
      'a',
    );
  });

  it('re-enables a professor', async () => {
    preferences.removeExclusion.mockResolvedValue(undefined);

    await expect(
      controller.removeExclusion(subjectId, professorId, user),
    ).resolves.toBeUndefined();
    expect(preferences.removeExclusion).toHaveBeenCalledWith(
      subjectId,
      professorId,
      'user-1',
    );
  });

  describe('updateHours', () => {
    it('stores a valid range in minutes', async () => {
      preferences.setHours.mockResolvedValue({
        desde: '07:00',
        hasta: '14:00',
      });

      await expect(
        controller.updateHours({ desde: '07:00', hasta: '14:00' }, user),
      ).resolves.toEqual({ desde: '07:00', hasta: '14:00' });
      expect(preferences.setHours).toHaveBeenCalledWith('user-1', {
        earliestStartMin: 420,
        latestEndMin: 840,
      });
    });

    it('clears the range with null limits', async () => {
      preferences.setHours.mockResolvedValue({ desde: null, hasta: null });

      await controller.updateHours({ desde: null, hasta: null }, user);

      expect(preferences.setHours).toHaveBeenCalledWith('user-1', {
        earliestStartMin: null,
        latestEndMin: null,
      });
    });

    it.each([
      { desde: '07:15', hasta: null },
      { desde: '25:00', hasta: null },
      { desde: '15:00', hasta: '14:00' },
      { desde: '14:00', hasta: '14:00' },
      { desde: 420, hasta: null },
    ])('rejects %j with a reason', async (body) => {
      await expect(
        Promise.resolve().then(() =>
          controller.updateHours(body as unknown as UpdateHoursDto, user),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(preferences.setHours).not.toHaveBeenCalled();
    });
  });

  it('propagates NotFoundException from the service', async () => {
    preferences.addSelection.mockRejectedValue(new NotFoundException());
    preferences.addExclusion.mockRejectedValue(new NotFoundException());

    await expect(
      controller.addSelection(subjectId, user),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.addExclusion(subjectId, professorId, user),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

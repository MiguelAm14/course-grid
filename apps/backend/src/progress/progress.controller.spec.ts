import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthUser } from '@course-grid/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { UpdateApprovalDto } from './dto/update-approval.dto.js';
import { ProgressController } from './progress.controller.js';
import type { ProgressService } from './progress.service.js';

const subjectId = '11111111-1111-4111-8111-111111111111';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: 'a',
  isGuest: false,
};

describe('ProgressController', () => {
  const progress = {
    listSubjects: vi.fn(),
    setApproval: vi.fn(),
  };

  let controller: ProgressController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ProgressController(progress as unknown as ProgressService);
  });

  it('protects the routes with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      ProgressController,
    ) as unknown[];

    expect(guards).toContain(JwtAuthGuard);
  });

  describe('listSubjects', () => {
    it('lists the subjects of the career of the account', async () => {
      const response = { plan: 'a', subjects: [] };
      progress.listSubjects.mockResolvedValue(response);

      await expect(controller.listSubjects(user)).resolves.toBe(response);
      expect(progress.listSubjects).toHaveBeenCalledWith('a', 'user-1');
    });

    it('asks for a career first when the account has none', async () => {
      await expect(
        controller.listSubjects({ ...user, plan: null }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(progress.listSubjects).not.toHaveBeenCalled();
    });
  });

  describe('setApproval', () => {
    it.each([undefined, null, 'true', 1])(
      'rejects a non-boolean approved value (%s)',
      async (approved) => {
        await expect(
          controller.setApproval(
            subjectId,
            { approved } as unknown as UpdateApprovalDto,
            user,
          ),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(progress.setApproval).not.toHaveBeenCalled();
      },
    );

    it('rejects a missing body', async () => {
      await expect(
        controller.setApproval(
          subjectId,
          undefined as unknown as UpdateApprovalDto,
          user,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([true, false])(
      'returns the resulting state for approved=%s',
      async (approved) => {
        progress.setApproval.mockResolvedValue({ subjectId, approved });

        await expect(
          controller.setApproval(subjectId, { approved }, user),
        ).resolves.toEqual({ subjectId, approved });
        expect(progress.setApproval).toHaveBeenCalledWith(
          subjectId,
          'user-1',
          approved,
          'a',
        );
      },
    );

    it('propagates NotFoundException for an unknown subject', async () => {
      progress.setApproval.mockRejectedValue(new NotFoundException());

      await expect(
        controller.setApproval(subjectId, { approved: true }, user),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

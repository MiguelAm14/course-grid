import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthUser } from '@course-grid/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AccountController } from './account.controller.js';
import type { AccountService } from './account.service.js';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: null,
  isGuest: false,
};

describe('AccountController', () => {
  const account = { setPlan: vi.fn() };
  let controller: AccountController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AccountController(account as unknown as AccountService);
  });

  it('is protected by the session guard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      AccountController,
    ) as unknown[];

    expect(guards).toContain(JwtAuthGuard);
  });

  it('passes the trimmed code and the authenticated user id', async () => {
    account.setPlan.mockResolvedValue({ plan: 'a' });

    await expect(controller.setPlan({ plan: ' a ' }, user)).resolves.toEqual({
      plan: 'a',
    });
    expect(account.setPlan).toHaveBeenCalledWith('user-1', 'a');
  });

  it.each([undefined, null, '', '   ', 'x'.repeat(11), 7])(
    'rejects an invalid plan (%s)',
    async (plan) => {
      await expect(
        controller.setPlan({ plan } as unknown as { plan: string }, user),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(account.setPlan).not.toHaveBeenCalled();
    },
  );
});

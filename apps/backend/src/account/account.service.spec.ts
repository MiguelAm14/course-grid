import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AccountService } from './account.service.js';

describe('AccountService', () => {
  const prisma = {
    academicPlan: { findUnique: vi.fn() },
    user: { update: vi.fn() },
  };
  let service: AccountService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AccountService(prisma as unknown as PrismaService);
  });

  it('saves the career of the account and returns its code', async () => {
    prisma.academicPlan.findUnique.mockResolvedValue({
      id: 'plan-8',
      code: '8',
    });
    prisma.user.update.mockResolvedValue({});

    await expect(service.setPlan('user-1', '8')).resolves.toEqual({
      plan: '8',
    });

    expect(prisma.academicPlan.findUnique).toHaveBeenCalledWith({
      where: { code: '8' },
      select: { id: true, code: true },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { planId: 'plan-8' },
    });
  });

  it('rejects an unknown career without touching the account', async () => {
    prisma.academicPlan.findUnique.mockResolvedValue(null);

    await expect(service.setPlan('user-1', 'nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

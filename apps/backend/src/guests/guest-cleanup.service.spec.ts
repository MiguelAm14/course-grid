import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { GuestCleanupService } from './guest-cleanup.service.js';

function setup(env: Record<string, string> = { JWT_SECRET: 's' }) {
  const deleteMany = vi.fn().mockResolvedValue({ count: 2 });
  const service = new GuestCleanupService(
    { user: { deleteMany } } as unknown as PrismaService,
    new ConfigService(env),
  );
  return { service, deleteMany };
}

describe('GuestCleanupService', () => {
  it('deletes only guests idle longer than the session days', async () => {
    const { service, deleteMany } = setup();
    const now = new Date('2027-01-20T12:00:00.000Z');

    await expect(service.deleteInactive(now)).resolves.toBe(2);
    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        isGuest: true,
        lastSeenAt: { lt: new Date('2027-01-05T12:00:00.000Z') },
      },
    });
  });

  it('follows GUEST_SESSION_DAYS', async () => {
    const { service, deleteMany } = setup({
      JWT_SECRET: 's',
      GUEST_SESSION_DAYS: '3',
    });

    await service.deleteInactive(new Date('2027-01-20T00:00:00.000Z'));
    expect(deleteMany.mock.calls[0][0].where.lastSeenAt.lt).toEqual(
      new Date('2027-01-17T00:00:00.000Z'),
    );
  });
});

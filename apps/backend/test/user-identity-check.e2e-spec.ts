import 'dotenv/config';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ConfigService } from '@nestjs/config';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

describeDb('User_identity_check (e2e)', () => {
  let prisma: PrismaService;
  const ids: string[] = [];

  beforeAll(() => {
    prisma = new PrismaService(new ConfigService(process.env));
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('rejects a non-guest without a Google identity', async () => {
    await expect(
      prisma.user.create({ data: { isGuest: false, email: null } }),
    ).rejects.toThrow(/User_identity_check/);
    await expect(
      prisma.user.create({ data: { googleId: 'g-only', isGuest: false } }),
    ).rejects.toThrow(/User_identity_check/);
  });

  it('accepts a guest with no googleId, email or name', async () => {
    const guest = await prisma.user.create({ data: { isGuest: true } });
    ids.push(guest.id);

    expect(guest).toMatchObject({ googleId: null, email: null, name: null });
  });

  it('rejects turning a Google account into an anonymous non-guest', async () => {
    const guest = await prisma.user.create({ data: { isGuest: true } });
    ids.push(guest.id);

    await expect(
      prisma.user.update({ where: { id: guest.id }, data: { isGuest: false } }),
    ).rejects.toThrow(/User_identity_check/);
  });
});

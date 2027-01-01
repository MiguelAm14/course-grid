import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GuestsModule } from '../src/guests/guests.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestGuest,
  createTestUser,
  deleteTestUsers,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const DAY_MS = 24 * 60 * 60 * 1000;
const refreshKey = `e2e-guest-key-${'k'.repeat(32)}`;

describeDb('Guest cleanup (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: string[] = [];
  const emails: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              SCRAPER_REFRESH_KEY: refreshKey,
              SCRAPER_ADMIN_EMAILS: 'nobody@example.com',
            }),
          ],
        }),
        PrismaModule,
        GuestsModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
  }, 45_000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await deleteTestUsers(prisma, emails);
    await app.close();
  });

  it('deletes only guests idle for over 15 days, with their data', async () => {
    // Other test runs may leave idle guests; start from a clean slate.
    await prisma.user.deleteMany({
      where: {
        isGuest: true,
        lastSeenAt: { lt: new Date(Date.now() - 15 * DAY_MS) },
      },
    });

    const recent = await createTestGuest(prisma, {
      lastSeenAt: new Date(Date.now() - 3 * DAY_MS),
    });
    const stale = await createTestGuest(prisma, {
      lastSeenAt: new Date(Date.now() - 16 * DAY_MS),
    });
    const google = await createTestUser(prisma);
    emails.push(google.email);
    await prisma.user.update({
      where: { id: google.id },
      data: { lastSeenAt: new Date(Date.now() - 100 * DAY_MS) },
    });
    ids.push(recent.id, stale.id);

    const plan = await prisma.academicPlan.create({
      data: {
        code: `e2ec-${Math.random().toString(36).slice(2, 6)}`,
        name: 'X',
      },
    });
    const subject = await prisma.subject.create({
      data: { planId: plan.id, code: 'CLN-1', name: 'Limpieza' },
    });
    await prisma.approvedSubject.create({
      data: { userId: stale.id, subjectId: subject.id },
    });

    try {
      const first = await request(app.getHttpServer())
        .post('/api/guests/cleanup')
        .set('X-Refresh-Key', refreshKey)
        .expect(200);
      expect(first.body).toEqual({ deleted: 1 });

      expect(await prisma.user.count({ where: { id: stale.id } })).toBe(0);
      expect(
        await prisma.approvedSubject.count({ where: { userId: stale.id } }),
      ).toBe(0);
      expect(await prisma.user.count({ where: { id: recent.id } })).toBe(1);
      expect(await prisma.user.count({ where: { id: google.id } })).toBe(1);

      const second = await request(app.getHttpServer())
        .post('/api/guests/cleanup')
        .set('X-Refresh-Key', refreshKey)
        .expect(200);
      expect(second.body).toEqual({ deleted: 0 });
    } finally {
      await prisma.subject.deleteMany({ where: { planId: plan.id } });
      await prisma.academicPlan.delete({ where: { id: plan.id } });
    }
  });

  it('rejects a request without the key or an admin session', async () => {
    await request(app.getHttpServer()).post('/api/guests/cleanup').expect(401);
    await request(app.getHttpServer())
      .post('/api/guests/cleanup')
      .set('X-Refresh-Key', 'wrong')
      .expect(401);
  });
});

import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthSessionResponse } from '@course-grid/shared';
import { AccountModule } from '../src/account/account.module.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ProgressModule } from '../src/progress/progress.module.js';
import { ScraperModule } from '../src/scraper/scraper.module.js';
import {
  authCookie,
  createTestGuest,
  createTestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

const short = Math.random().toString(36).slice(2, 6);
const planCode = `e2eg-${short}`;
const DAY_MS = 24 * 60 * 60 * 1000;
const adminEmail = `guest-admin-${short}@example.com`;

async function buildApp(limit: string) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        load: [
          () => ({
            GUEST_LIMIT_PER_HOUR: limit,
            SCRAPER_ADMIN_EMAILS: adminEmail,
          }),
        ],
      }),
      PrismaModule,
      AuthModule,
      AccountModule,
      ProgressModule,
      ScraperModule,
    ],
  }).compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  await app.init();

  return app;
}

/** `name=value` of the session cookie in a `Set-Cookie` header. */
function sessionCookie(setCookie: string[] | undefined): string {
  const header = setCookie?.find((value) => value.startsWith('cg_session='));
  return header ? header.split(';')[0] : '';
}

describeDb('Guest sessions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let planId: string;
  let subjectId: string;
  const guestIds: string[] = [];
  const emails: string[] = [];

  beforeAll(async () => {
    app = await buildApp('1000');
    prisma = app.get(PrismaService);

    const plan = await prisma.academicPlan.create({
      data: { code: planCode, name: `CARRERA ${planCode}` },
    });
    planId = plan.id;
    const subject = await prisma.subject.create({
      data: { planId, code: `G-${short}`, name: 'Materia guest' },
    });
    subjectId = subject.id;
  }, 45_000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: guestIds } } });
    await deleteTestUsers(prisma, emails);
    await prisma.subject.deleteMany({ where: { planId } });
    await prisma.academicPlan.delete({ where: { id: planId } });
    await app.close();
  });

  async function newGuest() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/guest')
      .expect(201);
    const body = response.body as AuthSessionResponse;
    guestIds.push(body.user.id);

    return {
      body,
      cookie: sessionCookie(
        response.headers['set-cookie'] as unknown as string[],
      ),
      response,
    };
  }

  it('creates a guest without personal data and a 15-day cookie', async () => {
    const { body, response } = await newGuest();

    expect(body.user).toMatchObject({
      isGuest: true,
      email: null,
      name: null,
      plan: null,
    });
    const days = (new Date(body.expiresAt).getTime() - Date.now()) / DAY_MS;
    expect(days).toBeGreaterThan(14.9);
    expect(days).toBeLessThanOrEqual(15);

    const header = (response.headers['set-cookie'] as unknown as string[]).join(
      ';',
    );
    expect(header).toContain('HttpOnly');

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: body.user.id },
    });
    expect(row).toMatchObject({
      isGuest: true,
      googleId: null,
      email: null,
      name: null,
    });
  });

  it('reuses a valid session and replaces an invalid cookie', async () => {
    const guest = await newGuest();

    const reused = await request(app.getHttpServer())
      .post('/api/auth/guest')
      .set('Cookie', guest.cookie)
      .expect(200);
    expect((reused.body as AuthSessionResponse).user.id).toBe(
      guest.body.user.id,
    );
    expect(reused.headers['set-cookie']).toBeUndefined();

    const replaced = await request(app.getHttpServer())
      .post('/api/auth/guest')
      .set('Cookie', 'cg_session=garbage')
      .expect(201);
    const other = replaced.body as AuthSessionResponse;
    guestIds.push(other.user.id);
    expect(other.user.id).not.toBe(guest.body.user.id);
  });

  it('lets a guest use the student endpoints', async () => {
    const guest = await newGuest();
    const server = app.getHttpServer();

    await request(server)
      .put('/api/account/plan')
      .set('Cookie', guest.cookie)
      .send({ plan: planCode })
      .expect(200);

    await request(server)
      .put(`/api/progress/subjects/${subjectId}/approval`)
      .set('Cookie', guest.cookie)
      .send({ approved: true })
      .expect(200);

    const me = await request(server)
      .get('/api/auth/me')
      .set('Cookie', guest.cookie)
      .expect(200);
    expect((me.body as AuthSessionResponse).user.plan).toBe(planCode);
  });

  it('keeps guests out of the admin endpoints', async () => {
    const guest = await newGuest();

    await request(app.getHttpServer())
      .get('/api/scraper/status')
      .set('Cookie', guest.cookie)
      .expect(403);
  });

  it('renews an idle guest on /auth/me and leaves a fresh one alone', async () => {
    const idle = await createTestGuest(prisma, {
      lastSeenAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });
    guestIds.push(idle.id);
    const idleCookie = authCookie(signSessionToken(idle.id, idle.tokenVersion));

    const renewed = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', idleCookie)
      .expect(200);
    expect(renewed.headers['set-cookie']).toBeDefined();
    const days =
      (new Date((renewed.body as AuthSessionResponse).expiresAt).getTime() -
        Date.now()) /
      DAY_MS;
    expect(days).toBeGreaterThan(14.9);
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: idle.id },
    });
    expect(Date.now() - after.lastSeenAt.getTime()).toBeLessThan(60_000);

    const again = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', idleCookie)
      .expect(200);
    expect(again.headers['set-cookie']).toBeUndefined();
  });

  it('never renews or touches a Google account', async () => {
    const student = await createTestUser(prisma);
    emails.push(student.email);
    const old = new Date(Date.now() - 5 * DAY_MS);
    await prisma.user.update({
      where: { id: student.id },
      data: { lastSeenAt: old },
    });

    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', authCookie(signSessionToken(student.id, 0)))
      .expect(200);

    expect(response.headers['set-cookie']).toBeUndefined();
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: student.id },
    });
    expect(row.lastSeenAt.getTime()).toBe(old.getTime());
  });

  it('deletes a guest and all its data on DELETE /auth/guest', async () => {
    const guest = await newGuest();
    const server = app.getHttpServer();
    await request(server)
      .put('/api/account/plan')
      .set('Cookie', guest.cookie)
      .send({ plan: planCode })
      .expect(200);
    await request(server)
      .put(`/api/progress/subjects/${subjectId}/approval`)
      .set('Cookie', guest.cookie)
      .send({ approved: true })
      .expect(200);

    const response = await request(server)
      .delete('/api/auth/guest')
      .set('Cookie', guest.cookie)
      .expect(204);
    expect(
      (response.headers['set-cookie'] as unknown as string[]).join(';'),
    ).toContain('cg_session=;');

    expect(await prisma.user.count({ where: { id: guest.body.user.id } })).toBe(
      0,
    );
    expect(
      await prisma.approvedSubject.count({
        where: { userId: guest.body.user.id },
      }),
    ).toBe(0);
  });

  it('refuses to delete a Google account and needs a session', async () => {
    const student = await createTestUser(prisma);
    emails.push(student.email);

    await request(app.getHttpServer())
      .delete('/api/auth/guest')
      .set('Cookie', authCookie(signSessionToken(student.id, 0)))
      .expect(403);
    expect(await prisma.user.count({ where: { id: student.id } })).toBe(1);

    await request(app.getHttpServer()).delete('/api/auth/guest').expect(401);
  });
});

describeDb('Guest creation limit (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await buildApp('3');
    prisma = app.get(PrismaService);
  }, 45_000);

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 after the limit and creates no more guests', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const response = await request(app.getHttpServer())
        .post('/api/auth/guest')
        .expect(201);
      ids.push((response.body as AuthSessionResponse).user.id);
    }
    const before = await prisma.user.count({ where: { isGuest: true } });

    const limited = await request(app.getHttpServer())
      .post('/api/auth/guest')
      .expect(429);
    expect((limited.body as { message: string }).message).toContain(
      'Se crearon muchas cuentas de invitado',
    );
    expect(limited.headers['set-cookie']).toBeUndefined();
    expect(await prisma.user.count({ where: { isGuest: true } })).toBe(before);

    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  });
});

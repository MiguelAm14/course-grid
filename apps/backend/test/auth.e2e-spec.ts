import 'dotenv/config';

import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  authCookie,
  createTestUser,
  deleteTestUsers,
  signSessionToken,
} from './fixtures/auth.fixture.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const describeDb = hasDatabase ? describe : describe.skip;

describeDb('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let authService: AuthService;
  const emails: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        AuthModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);
    authService = app.get(AuthService);
  });

  afterAll(async () => {
    await deleteTestUsers(prisma, emails);
    await app.close();
  });

  it('rejects /auth/me without a session', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('creates the user on the first login and reuses it on the second', async () => {
    const googleId = `google-${Date.now()}`;
    const email = `first-${Date.now()}@example.com`;
    emails.push(email);

    const first = await authService.validateGoogleUser({
      googleId,
      email,
      name: 'Ana',
      photoUrl: null,
    });

    const second = await authService.validateGoogleUser({
      googleId,
      email,
      name: 'Ana Actualizada',
      photoUrl: 'https://example.com/ana.png',
    });

    expect(second.id).toBe(first.id);
    expect(second.name).toBe('Ana Actualizada');
    expect(second.photoUrl).toBe('https://example.com/ana.png');

    const count = await prisma.user.count({ where: { email } });
    expect(count).toBe(1);
  });

  it('returns the session user with a valid cookie', async () => {
    const user = await createTestUser(prisma, {
      email: `cookie-${Date.now()}@example.com`,
    });
    emails.push(user.email);

    const token = signSessionToken(user.id, user.tokenVersion);
    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', authCookie(token))
      .expect(200);

    expect(response.body.user).toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      photoUrl: null,
      plan: null,
      isGuest: false,
    });
    expect(typeof response.body.expiresAt).toBe('string');
  });

  it('accepts a bearer token', async () => {
    const user = await createTestUser(prisma, {
      email: `bearer-${Date.now()}@example.com`,
    });
    emails.push(user.email);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${signSessionToken(user.id)}`)
      .expect(200);
  });

  it('rejects a token with a revoked version', async () => {
    const user = await createTestUser(prisma, {
      email: `revoked-${Date.now()}@example.com`,
      tokenVersion: 1,
    });
    emails.push(user.email);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', authCookie(signSessionToken(user.id, 0)))
      .expect(401);
  });

  it('logs out, clears the cookie and invalidates the token', async () => {
    const user = await createTestUser(prisma, {
      email: `logout-${Date.now()}@example.com`,
    });
    emails.push(user.email);
    const token = signSessionToken(user.id);

    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', authCookie(token))
      .expect(204);

    const setCookie = response.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    expect(cookies.some((value) => value.startsWith('cg_session=;'))).toBe(
      true,
    );

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', authCookie(token))
      .expect(401);

    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(refreshed.tokenVersion).toBe(1);
  });

  it('logs out idempotently without a session', async () => {
    await request(app.getHttpServer()).post('/api/auth/logout').expect(204);
  });
});

import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../generated/prisma/client.js';
import { SESSION_COOKIE } from './auth.config.js';
import { AuthController } from './auth.controller.js';
import { NotAGuestError } from './auth.service.js';
import type {
  AuthenticatedSession,
  AuthService,
  GoogleSignIn,
} from './auth.service.js';
import { GuestLimiter } from './guest-limiter.js';

const expiresAt = new Date('2026-11-20T00:00:00.000Z');

const user = {
  id: 'user-1',
  googleId: 'google-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  tokenVersion: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
} as User;

const session: AuthenticatedSession = {
  user: {
    id: 'user-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    plan: null,
    isGuest: false,
  },
  expiresAt,
};

function config(): ConfigService {
  return new ConfigService({
    JWT_SECRET: 'test-secret',
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    FRONTEND_URL: 'http://localhost:5173/',
    COOKIE_SECURE: 'false',
    GUEST_LIMIT_PER_HOUR: '2',
  });
}

describe('AuthController', () => {
  const auth = {
    issueSession: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
    createGuest: vi.fn(),
    touchGuest: vi.fn(),
    deleteGuest: vi.fn(),
    tokenVersionOf: vi.fn(),
  };
  let controller: AuthController;
  let response: {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
    redirect: ReturnType<typeof vi.fn>;
    status: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AuthController(
      auth as unknown as AuthService,
      config(),
      new GuestLimiter(),
    );
    response = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
      status: vi.fn(),
      redirect: vi.fn(),
    };
  });

  it('leaves the redirect to Passport on the start route', () => {
    expect(controller.googleLogin()).toBeUndefined();
  });

  it('issues the session cookie and redirects to Inicio', async () => {
    auth.issueSession.mockResolvedValue({
      token: 'jwt-token',
      expiresAt,
    });

    await controller.googleCallback(
      { user: { user, merged: false } } as unknown as Request & {
        user?: GoogleSignIn;
      },
      response as unknown as Response,
    );

    expect(auth.issueSession).toHaveBeenCalledWith(user, {});
    expect(response.cookie).toHaveBeenCalledWith(
      SESSION_COOKIE,
      'jwt-token',
      expect.objectContaining({
        httpOnly: true,
        path: '/',
        expires: expiresAt,
      }),
    );
    expect(response.clearCookie).toHaveBeenCalledWith('cg_oauth_state', {
      path: '/api/auth',
    });
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'http://localhost:5173/',
    );
  });

  it('adds ?auth=merged after merging a guest into an account', async () => {
    auth.issueSession.mockResolvedValue({ token: 'jwt-token', expiresAt });

    await controller.googleCallback(
      { user: { user, merged: true } } as unknown as Request & {
        user?: GoogleSignIn;
      },
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'http://localhost:5173/?auth=merged',
    );
  });

  it('redirects to the error page when the profile is missing', async () => {
    await controller.googleCallback(
      {} as Request & { user?: GoogleSignIn },
      response as unknown as Response,
    );

    expect(auth.issueSession).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'http://localhost:5173/?auth=oauth_failed',
    );
  });

  it('returns the current session', async () => {
    await expect(
      controller.me(session, response as unknown as Response),
    ).resolves.toEqual({
      user: session.user,
      expiresAt: expiresAt.toISOString(),
    });
    expect(auth.touchGuest).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
  });

  describe('guests', () => {
    const guestUser = {
      id: 'guest-1',
      tokenVersion: 0,
      isGuest: true,
      email: null,
      name: null,
      photoUrl: null,
      plan: null,
    };
    const guestSession: AuthenticatedSession = {
      user: { ...session.user, ...guestUser },
      expiresAt,
    };
    const issued = {
      token: 'guest-jwt',
      expiresAt: new Date('2027-01-16T00:00:00.000Z'),
    };
    const anonymous = { cookies: {}, headers: {}, ip: '1.2.3.4' };

    it('creates a guest with a 15-day cookie', async () => {
      auth.createGuest.mockResolvedValue(guestUser);
      auth.issueSession.mockResolvedValue(issued);

      const result = await controller.startGuest(
        anonymous as unknown as Request,
        response as unknown as Response,
      );

      expect(auth.issueSession).toHaveBeenCalledWith(guestUser, {
        expiresInSeconds: 15 * 24 * 60 * 60,
      });
      expect(response.cookie).toHaveBeenCalledWith(
        SESSION_COOKIE,
        'guest-jwt',
        expect.objectContaining({ httpOnly: true, expires: issued.expiresAt }),
      );
      expect(response.status).toHaveBeenCalledWith(201);
      expect(result.user).toMatchObject({ isGuest: true, email: null });
    });

    it('reuses a valid session without creating another guest', async () => {
      auth.resolveSession.mockResolvedValue(guestSession);

      const result = await controller.startGuest(
        { ...anonymous, cookies: { cg_session: 'jwt' } } as unknown as Request,
        response as unknown as Response,
      );

      expect(auth.createGuest).not.toHaveBeenCalled();
      expect(response.status).toHaveBeenCalledWith(200);
      expect(result.user.id).toBe('guest-1');
    });

    it('answers 429 once the address is over the limit', async () => {
      auth.createGuest.mockResolvedValue(guestUser);
      auth.issueSession.mockResolvedValue(issued);
      const call = () =>
        controller.startGuest(
          anonymous as unknown as Request,
          response as unknown as Response,
        );

      await call();
      await call();
      await expect(call()).rejects.toMatchObject({ status: 429 });
      expect(auth.createGuest).toHaveBeenCalledTimes(2);
    });

    it('renews the cookie only when the guest was touched', async () => {
      auth.touchGuest.mockResolvedValue(true);
      auth.tokenVersionOf.mockResolvedValue(0);
      auth.issueSession.mockResolvedValue(issued);

      const renewed = await controller.me(
        guestSession,
        response as unknown as Response,
      );
      expect(renewed.expiresAt).toBe(issued.expiresAt.toISOString());
      expect(response.cookie).toHaveBeenCalledTimes(1);

      response.cookie.mockClear();
      auth.touchGuest.mockResolvedValue(false);
      const kept = await controller.me(
        guestSession,
        response as unknown as Response,
      );
      expect(kept.expiresAt).toBe(expiresAt.toISOString());
      expect(response.cookie).not.toHaveBeenCalled();
    });

    it('deletes the guest and clears the cookie', async () => {
      await controller.leaveGuest(
        guestSession,
        response as unknown as Response,
      );

      expect(auth.deleteGuest).toHaveBeenCalledWith('guest-1');
      expect(response.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, {
        path: '/',
      });
    });

    it('refuses to delete a Google account', async () => {
      auth.deleteGuest.mockRejectedValue(new NotAGuestError());

      await expect(
        controller.leaveGuest(session, response as unknown as Response),
      ).rejects.toMatchObject({ status: 403 });
      expect(response.clearCookie).not.toHaveBeenCalled();
    });
  });

  it('revokes the session and clears the cookie', async () => {
    auth.resolveSession.mockResolvedValue(session);

    await controller.logout(
      {
        cookies: { cg_session: 'jwt-token' },
        headers: {},
      } as unknown as Request,
      response as unknown as Response,
    );

    expect(auth.resolveSession).toHaveBeenCalledWith('jwt-token');
    expect(auth.logout).toHaveBeenCalledWith('user-1');
    expect(response.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, {
      path: '/',
    });
  });

  it('clears the cookie even without a valid token', async () => {
    await controller.logout(
      { cookies: {}, headers: {} } as unknown as Request,
      response as unknown as Response,
    );

    expect(auth.resolveSession).not.toHaveBeenCalled();
    expect(auth.logout).not.toHaveBeenCalled();
    expect(response.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, {
      path: '/',
    });
  });
});

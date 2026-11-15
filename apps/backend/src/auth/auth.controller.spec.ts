import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../generated/prisma/client.js';
import { SESSION_COOKIE } from './auth.config.js';
import { AuthController } from './auth.controller.js';
import type { AuthenticatedSession, AuthService } from './auth.service.js';

const expiresAt = new Date('2026-11-20T00:00:00.000Z');

const user = {
  id: 'user-1',
  googleId: 'google-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  preferredShift: 'ANY',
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
    preferredShift: 'ANY',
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
  });
}

describe('AuthController', () => {
  const auth = {
    issueSession: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  };
  let controller: AuthController;
  let response: {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
    redirect: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AuthController(auth as unknown as AuthService, config());
    response = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
      redirect: vi.fn(),
    };
  });

  it('leaves the redirect to Passport on the start route', () => {
    expect(controller.googleLogin()).toBeUndefined();
  });

  it('issues the session cookie and redirects to the profile', async () => {
    auth.issueSession.mockResolvedValue({
      token: 'jwt-token',
      expiresAt,
    });

    await controller.googleCallback(
      { user } as unknown as Request & { user?: User },
      response as unknown as Response,
    );

    expect(auth.issueSession).toHaveBeenCalledWith(user);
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
      'http://localhost:5173/profile',
    );
  });

  it('redirects to the error page when the profile is missing', async () => {
    await controller.googleCallback(
      {} as Request & { user?: User },
      response as unknown as Response,
    );

    expect(auth.issueSession).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      'http://localhost:5173/?auth=oauth_failed',
    );
  });

  it('returns the current session', () => {
    expect(controller.me(session)).toEqual({
      user: session.user,
      expiresAt: expiresAt.toISOString(),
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

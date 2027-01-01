import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth.service.js';
import type { AuthenticatedSession } from '../auth.service.js';
import { extractSessionToken, JwtAuthGuard } from './jwt-auth.guard.js';

const session: AuthenticatedSession = {
  user: {
    id: 'user-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    plan: null,
    isGuest: false,
  },
  expiresAt: new Date('2026-11-20T00:00:00.000Z'),
};

function contextWith(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('extractSessionToken', () => {
  it('prefers the session cookie', () => {
    expect(
      extractSessionToken({
        cookies: { cg_session: 'cookie-token' },
        headers: { authorization: 'Bearer header-token' },
      } as unknown as Request),
    ).toBe('cookie-token');
  });

  it('falls back to a bearer header', () => {
    expect(
      extractSessionToken({
        cookies: {},
        headers: { authorization: 'bearer header-token' },
      } as unknown as Request),
    ).toBe('header-token');
  });

  it('returns null without a cookie or bearer token', () => {
    expect(
      extractSessionToken({
        cookies: {},
        headers: {},
      } as unknown as Request),
    ).toBeNull();
    expect(
      extractSessionToken({
        cookies: { cg_session: '   ' },
        headers: { authorization: 'Basic abc' },
      } as unknown as Request),
    ).toBeNull();
  });
});

describe('JwtAuthGuard', () => {
  const auth = { resolveSession: vi.fn() };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new JwtAuthGuard(auth as unknown as AuthService);
  });

  it('rejects requests without a token', async () => {
    await expect(
      guard.canActivate(contextWith({ cookies: {}, headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(auth.resolveSession).not.toHaveBeenCalled();
  });

  it('rejects invalid, expired or revoked sessions', async () => {
    auth.resolveSession.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        contextWith({
          cookies: { cg_session: 'bad-token' },
          headers: {},
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    auth.resolveSession.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        contextWith({
          cookies: { cg_session: 'expired-token' },
          headers: {},
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(auth.resolveSession).toHaveBeenCalledWith('expired-token');
  });

  it('rejects a token whose user was deleted', async () => {
    auth.resolveSession.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        contextWith({
          cookies: { cg_session: 'deleted-user-token' },
          headers: {},
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token with a revoked session version', async () => {
    auth.resolveSession.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        contextWith({
          cookies: { cg_session: 'revoked-version-token' },
          headers: {},
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches the session for a valid token', async () => {
    auth.resolveSession.mockResolvedValue(session);
    const request: Record<string, unknown> = {
      cookies: { cg_session: 'good-token' },
      headers: {},
    };

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);

    expect(auth.resolveSession).toHaveBeenCalledWith('good-token');
    expect(request.auth).toBe(session);
  });

  it('accepts a bearer token when there is no cookie', async () => {
    auth.resolveSession.mockResolvedValue(session);

    await expect(
      guard.canActivate(
        contextWith({
          cookies: {},
          headers: { authorization: 'Bearer good-token' },
        }),
      ),
    ).resolves.toBe(true);
    expect(auth.resolveSession).toHaveBeenCalledWith('good-token');
  });
});

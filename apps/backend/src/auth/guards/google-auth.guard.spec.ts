import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OAUTH_STATE_COOKIE } from '../auth.config.js';
import { GoogleAuthGuard } from './google-auth.guard.js';

function configured(): ConfigService {
  return new ConfigService({
    JWT_SECRET: 'test-secret',
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    FRONTEND_URL: 'http://localhost:5173',
    COOKIE_SECURE: 'false',
  });
}

function contextWith(
  request: Record<string, unknown>,
  response: Record<string, unknown>,
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
}

describe('GoogleAuthGuard', () => {
  let response: {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    response = { cookie: vi.fn(), clearCookie: vi.fn() };
  });

  it('fails closed while Google is not configured', () => {
    const guard = new GoogleAuthGuard(
      new ConfigService({ JWT_SECRET: 'test-secret' }),
    );

    expect(() =>
      guard.getAuthenticateOptions(
        contextWith(
          { path: '/api/auth/google', cookies: {}, query: {} },
          response,
        ),
      ),
    ).toThrow(ServiceUnavailableException);
  });

  it('creates and stores the OAuth state on the start route', () => {
    const guard = new GoogleAuthGuard(configured());

    const options = guard.getAuthenticateOptions(
      contextWith(
        { path: '/api/auth/google', cookies: {}, query: {} },
        response,
      ),
    ) as Record<string, unknown>;
    const state = options.state;

    expect(typeof state).toBe('string');
    expect(options.prompt).toBe('select_account');
    expect(response.cookie).toHaveBeenCalledWith(
      OAUTH_STATE_COOKIE,
      state,
      expect.objectContaining({
        httpOnly: true,
        path: '/api/auth',
      }),
    );
  });

  it('accepts a matching state on the callback and redirects failures', () => {
    const guard = new GoogleAuthGuard(configured());

    const options = guard.getAuthenticateOptions(
      contextWith(
        {
          path: '/api/auth/google/callback',
          cookies: { cg_oauth_state: 'state-123' },
          query: { state: 'state-123' },
        },
        response,
      ),
    ) as Record<string, unknown>;

    expect(options.failureRedirect).toBe(
      'http://localhost:5173/?auth=oauth_failed',
    );
    expect(response.clearCookie).toHaveBeenCalledWith(OAUTH_STATE_COOKIE, {
      path: '/api/auth',
    });
  });

  it('rejects a missing or mismatched state on the callback', () => {
    const guard = new GoogleAuthGuard(configured());

    expect(() =>
      guard.getAuthenticateOptions(
        contextWith(
          {
            path: '/api/auth/google/callback',
            cookies: {},
            query: { state: 'state-123' },
          },
          response,
        ),
      ),
    ).toThrow(UnauthorizedException);

    expect(() =>
      guard.getAuthenticateOptions(
        contextWith(
          {
            path: '/api/auth/google/callback',
            cookies: { cg_oauth_state: 'state-123' },
            query: { state: 'state-999' },
          },
          response,
        ),
      ),
    ).toThrow(UnauthorizedException);
  });
});

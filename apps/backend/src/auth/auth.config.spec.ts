import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import {
  clearOAuthStateCookieOptions,
  clearSessionCookieOptions,
  isGoogleConfigured,
  loadAuthConfig,
  oauthStateCookieOptions,
  parseDurationMs,
  sessionCookieOptions,
} from './auth.config.js';

function config(values: Record<string, string> = {}): ConfigService {
  return new ConfigService({ JWT_SECRET: 'test-secret', ...values });
}

describe('loadAuthConfig', () => {
  it('requires JWT_SECRET', () => {
    const previous = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;

    try {
      expect(() => loadAuthConfig(new ConfigService({}))).toThrowError(
        /JWT_SECRET/,
      );
    } finally {
      if (previous !== undefined) {
        process.env.JWT_SECRET = previous;
      }
    }
  });

  it('provides local defaults', () => {
    const auth = loadAuthConfig(config());

    expect(auth).toMatchObject({
      googleClientId: null,
      googleClientSecret: null,
      googleCallbackUrl: 'http://localhost:3000/api/auth/google/callback',
      jwtSecret: 'test-secret',
      sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
      frontendUrl: 'http://localhost:5173',
      cookieSecure: false,
    });
  });

  it('parses JWT_EXPIRES_IN and normalizes the frontend URL', () => {
    const auth = loadAuthConfig(
      config({
        JWT_EXPIRES_IN: '2h',
        FRONTEND_URL: 'https://course-grid.example/',
      }),
    );

    expect(auth.sessionTtlMs).toBe(2 * 60 * 60 * 1000);
    expect(auth.frontendUrl).toBe('https://course-grid.example');
  });

  it('marks cookies as secure in production', () => {
    expect(
      loadAuthConfig(config({ NODE_ENV: 'production' })).cookieSecure,
    ).toBe(true);
  });

  it('honors an explicit COOKIE_SECURE flag', () => {
    expect(loadAuthConfig(config({ COOKIE_SECURE: 'true' })).cookieSecure).toBe(
      true,
    );
    expect(
      loadAuthConfig(config({ COOKIE_SECURE: 'false', NODE_ENV: 'production' }))
        .cookieSecure,
    ).toBe(false);
  });
});

describe('isGoogleConfigured', () => {
  it('returns false without credentials', () => {
    expect(isGoogleConfigured(loadAuthConfig(config()))).toBe(false);
  });

  it('returns false for placeholder credentials', () => {
    expect(
      isGoogleConfigured(
        loadAuthConfig(
          config({
            GOOGLE_CLIENT_ID: 'your-google-client-id',
            GOOGLE_CLIENT_SECRET: 'your-google-client-secret',
          }),
        ),
      ),
    ).toBe(false);
  });

  it('returns true with real credentials', () => {
    expect(
      isGoogleConfigured(
        loadAuthConfig(
          config({
            GOOGLE_CLIENT_ID: '123.apps.googleusercontent.com',
            GOOGLE_CLIENT_SECRET: 'secret',
          }),
        ),
      ),
    ).toBe(true);
  });
});

describe('parseDurationMs', () => {
  it('parses ms, seconds, minutes, hours and days', () => {
    expect(parseDurationMs('500ms', 1)).toBe(500);
    expect(parseDurationMs('30s', 1)).toBe(30_000);
    expect(parseDurationMs('15m', 1)).toBe(15 * 60 * 1000);
    expect(parseDurationMs('12h', 1)).toBe(12 * 60 * 60 * 1000);
    expect(parseDurationMs('7d', 1)).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('falls back for missing or invalid values', () => {
    expect(parseDurationMs(undefined, 99)).toBe(99);
    expect(parseDurationMs('soon', 99)).toBe(99);
    expect(parseDurationMs('0d', 99)).toBe(99);
  });
});

describe('cookie options', () => {
  const auth = loadAuthConfig(config({ COOKIE_SECURE: 'true' }));
  const expiresAt = new Date('2026-11-20T00:00:00.000Z');

  it('builds the session cookie', () => {
    expect(sessionCookieOptions(auth, expiresAt)).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      expires: expiresAt,
    });
  });

  it('builds the short-lived OAuth state cookie', () => {
    expect(oauthStateCookieOptions(auth)).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/api/auth',
      maxAge: 5 * 60 * 1000,
    });
  });

  it('clears cookies on their original paths', () => {
    expect(clearSessionCookieOptions()).toEqual({ path: '/' });
    expect(clearOAuthStateCookieOptions()).toEqual({ path: '/api/auth' });
  });
});

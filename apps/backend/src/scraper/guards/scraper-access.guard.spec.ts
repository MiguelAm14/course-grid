import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../../auth/auth.service.js';
import { ScraperAccessGuard } from './scraper-access.guard.js';

const KEY = 'k'.repeat(40);

type TestRequest = {
  headers: Record<string, string>;
  cookies?: Record<string, string>;
  auth?: unknown;
  refreshKeyAuth?: boolean;
};

function contextFor(request: TestRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function guardWith(
  env: Record<string, string>,
  session: { user: { email: string } } | null = null,
): ScraperAccessGuard {
  const auth = {
    resolveSession: vi.fn().mockResolvedValue(session),
  } as unknown as AuthService;
  return new ScraperAccessGuard(new ConfigService(env), auth);
}

describe('ScraperAccessGuard', () => {
  it('lets a valid refresh key through without a session', async () => {
    const request: TestRequest = { headers: { 'x-refresh-key': KEY } };

    await expect(
      guardWith({ SCRAPER_REFRESH_KEY: KEY }).canActivate(contextFor(request)),
    ).resolves.toBe(true);
    expect(request.refreshKeyAuth).toBe(true);
  });

  it('falls back to the session check with a wrong key', async () => {
    const request: TestRequest = {
      headers: { 'x-refresh-key': 'x'.repeat(40) },
    };

    await expect(
      guardWith({ SCRAPER_REFRESH_KEY: KEY }).canActivate(contextFor(request)),
    ).rejects.toThrow(UnauthorizedException);
    expect(request.refreshKeyAuth).toBeUndefined();
  });

  it('does not throw on a key of another length', async () => {
    const request: TestRequest = { headers: { 'x-refresh-key': 'short' } };

    await expect(
      guardWith({ SCRAPER_REFRESH_KEY: KEY }).canActivate(contextFor(request)),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('ignores a configured key shorter than 32 characters', async () => {
    const short = 'k'.repeat(31);
    const request: TestRequest = { headers: { 'x-refresh-key': short } };

    await expect(
      guardWith({ SCRAPER_REFRESH_KEY: short }).canActivate(
        contextFor(request),
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('keeps the admin session path when no key is configured', async () => {
    const request: TestRequest = {
      headers: { authorization: 'Bearer token' },
    };

    await expect(
      guardWith(
        { SCRAPER_ADMIN_EMAILS: 'admin@example.com' },
        { user: { email: 'admin@example.com' } },
      ).canActivate(contextFor(request)),
    ).resolves.toBe(true);
    expect(request.refreshKeyAuth).toBeUndefined();
  });

  it('still rejects a session outside the admin list', async () => {
    const request: TestRequest = {
      headers: { authorization: 'Bearer token' },
    };

    await expect(
      guardWith(
        { SCRAPER_ADMIN_EMAILS: 'admin@example.com', SCRAPER_REFRESH_KEY: KEY },
        { user: { email: 'student@example.com' } },
      ).canActivate(contextFor(request)),
    ).rejects.toThrow(ForbiddenException);
  });
});

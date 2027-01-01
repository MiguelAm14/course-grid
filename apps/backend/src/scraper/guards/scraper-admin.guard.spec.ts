import {
  type ExecutionContext,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { ScraperAdminGuard } from './scraper-admin.guard.js';

function contextWith(email?: string | null): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () =>
        email === undefined ? {} : { auth: { user: { email } } },
    }),
  } as unknown as ExecutionContext;
}

function guardWith(emails?: string): ScraperAdminGuard {
  return new ScraperAdminGuard(
    new ConfigService(
      emails === undefined ? {} : { SCRAPER_ADMIN_EMAILS: emails },
    ),
  );
}

describe('ScraperAdminGuard', () => {
  it('allows a listed admin email, ignoring case', () => {
    expect(
      guardWith('admin@example.com').canActivate(
        contextWith('Admin@Example.com'),
      ),
    ).toBe(true);
  });

  it('normalizes a list with spaces, commas and casing', () => {
    expect(
      guardWith(' a@example.com , B@Example.com ').canActivate(
        contextWith('b@example.com'),
      ),
    ).toBe(true);
  });

  it('rejects an authenticated user outside the allowlist', () => {
    expect(() =>
      guardWith('admin@example.com').canActivate(
        contextWith('student@example.com'),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects a guest, whose email is null', () => {
    expect(() =>
      guardWith('admin@example.com').canActivate(contextWith(null)),
    ).toThrow(ForbiddenException);
  });

  it('rejects a request without an authenticated user', () => {
    expect(() =>
      guardWith('admin@example.com').canActivate(contextWith()),
    ).toThrow(UnauthorizedException);
  });

  it('fails closed when the allowlist is missing', () => {
    const previous = process.env.SCRAPER_ADMIN_EMAILS;
    delete process.env.SCRAPER_ADMIN_EMAILS;

    try {
      expect(() =>
        guardWith(undefined).canActivate(contextWith('admin@example.com')),
      ).toThrow(ServiceUnavailableException);
    } finally {
      if (previous !== undefined) {
        process.env.SCRAPER_ADMIN_EMAILS = previous;
      }
    }
  });

  it('fails closed when the allowlist is blank', () => {
    expect(() =>
      guardWith('   ').canActivate(contextWith('admin@example.com')),
    ).toThrow(ServiceUnavailableException);
  });
});

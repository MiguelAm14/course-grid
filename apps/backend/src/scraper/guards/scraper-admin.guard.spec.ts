import {
  type ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { ScraperAdminGuard } from './scraper-admin.guard.js';

const TOKEN = 'test-admin-token';

function contextWith(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  } as unknown as ExecutionContext;
}

function guardWith(token?: string): ScraperAdminGuard {
  return new ScraperAdminGuard(
    new ConfigService(
      token === undefined ? {} : { SCRAPER_ADMIN_TOKEN: token },
    ),
  );
}

describe('ScraperAdminGuard', () => {
  it('allows a valid bearer token', () => {
    expect(guardWith(TOKEN).canActivate(contextWith(`Bearer ${TOKEN}`))).toBe(
      true,
    );
  });

  it('accepts a case-insensitive bearer scheme', () => {
    expect(guardWith(TOKEN).canActivate(contextWith(`bearer ${TOKEN}`))).toBe(
      true,
    );
  });

  it('rejects a missing authorization header', () => {
    expect(() => guardWith(TOKEN).canActivate(contextWith())).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a wrong token of the same length', () => {
    const wrong = 'test-admin-tokeX';

    expect(() =>
      guardWith(TOKEN).canActivate(contextWith(`Bearer ${wrong}`)),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a token with a different length without throwing from timingSafeEqual', () => {
    expect(() =>
      guardWith(TOKEN).canActivate(contextWith('Bearer short')),
    ).toThrow(UnauthorizedException);
  });

  it('rejects a non-bearer scheme', () => {
    expect(() =>
      guardWith(TOKEN).canActivate(contextWith(`Basic ${TOKEN}`)),
    ).toThrow(UnauthorizedException);
  });

  it('fails closed when the admin token is not configured', () => {
    expect(() =>
      guardWith(undefined).canActivate(contextWith(`Bearer ${TOKEN}`)),
    ).toThrow(ServiceUnavailableException);
  });

  it('fails closed when the admin token is blank', () => {
    expect(() =>
      guardWith('   ').canActivate(contextWith('Bearer    ')),
    ).toThrow(ServiceUnavailableException);
  });
});

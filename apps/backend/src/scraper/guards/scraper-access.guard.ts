import { timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AuthService } from '../../auth/auth.service.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import {
  loadScraperConfig,
  MIN_REFRESH_KEY_LENGTH,
} from '../scraper.config.js';
import { ScraperAdminGuard } from './scraper-admin.guard.js';

/** Header that carries the refresh key of the scheduled job. */
export const REFRESH_KEY_HEADER = 'x-refresh-key';

/** Request flag set when the refresh key, not a session, authorized it. */
export type RefreshKeyRequest = Request & { refreshKeyAuth?: boolean };

function sameKey(given: unknown, key: string): boolean {
  if (typeof given !== 'string') {
    return false;
  }

  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Authorizes a catalog refresh in one of two ways:
 *
 * 1. The `X-Refresh-Key` header matches `SCRAPER_REFRESH_KEY`, for the
 *    scheduled job that cannot hold a Google session.
 * 2. Otherwise, the usual admin session: a valid JWT whose email is in
 *    `SCRAPER_ADMIN_EMAILS`.
 *
 * A wrong key is never reported as such: the request just continues to the
 * session check, so it answers like a request without a key.
 */
@Injectable()
export class ScraperAccessGuard implements CanActivate {
  private readonly logger = new Logger(ScraperAccessGuard.name);
  private readonly refreshKey: string | null;
  private readonly session: JwtAuthGuard;
  private readonly admin: ScraperAdminGuard;

  constructor(config: ConfigService, auth: AuthService) {
    this.refreshKey = loadScraperConfig(config).refreshKey;
    this.session = new JwtAuthGuard(auth);
    this.admin = new ScraperAdminGuard(config);

    const raw = config.get<string>('SCRAPER_REFRESH_KEY')?.trim();
    if (raw && !this.refreshKey) {
      this.logger.warn(
        `SCRAPER_REFRESH_KEY is shorter than ${MIN_REFRESH_KEY_LENGTH} characters; the refresh key is disabled.`,
      );
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RefreshKeyRequest>();

    if (
      this.refreshKey !== null &&
      sameKey(request.headers?.[REFRESH_KEY_HEADER], this.refreshKey)
    ) {
      request.refreshKeyAuth = true;
      return true;
    }

    await this.session.canActivate(context);
    return this.admin.canActivate(context);
  }
}

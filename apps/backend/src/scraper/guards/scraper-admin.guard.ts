import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { loadScraperConfig } from '../scraper.config.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

/**
 * Protects the admin-only scraper endpoints with a static bearer token.
 *
 * This is a temporary guard until US-02.9 introduces JWT authentication. It
 * fails closed: if `SCRAPER_ADMIN_TOKEN` is not configured, every request is
 * rejected with 503 instead of leaving the endpoint open.
 */
@Injectable()
export class ScraperAdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = loadScraperConfig(this.config).adminToken?.trim();

    if (!expected) {
      throw new ServiceUnavailableException(
        'SCRAPER_ADMIN_TOKEN no está configurado; el refresco manual está deshabilitado.',
      );
    }

    const request = context.switchToHttp().getRequest<Request>();
    const provided = this.extractToken(request.headers.authorization);

    if (!provided || !this.matches(provided, expected)) {
      throw new UnauthorizedException('Token de administrador inválido.');
    }

    return true;
  }

  private extractToken(header: string | undefined): string | null {
    if (!header) {
      return null;
    }

    const match = BEARER_PATTERN.exec(header.trim());
    return match ? match[1].trim() : null;
  }

  /** Constant-time comparison that never throws on length mismatch. */
  private matches(provided: string, expected: string): boolean {
    const providedBuffer = Buffer.from(provided, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');

    return (
      providedBuffer.length === expectedBuffer.length &&
      timingSafeEqual(providedBuffer, expectedBuffer)
    );
  }
}

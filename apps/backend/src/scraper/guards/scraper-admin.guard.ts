import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { loadScraperConfig } from '../scraper.config.js';

/**
 * Protects the admin-only scraper endpoints.
 *
 * The authenticated user must already exist (validated by `JwtAuthGuard`) and
 * its email must be in `SCRAPER_ADMIN_EMAILS`. It fails closed: without an
 * allowlist every request is rejected with 503 instead of leaving the endpoint
 * open.
 */
@Injectable()
export class ScraperAdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const allowed = loadScraperConfig(this.config).adminEmails;

    if (allowed.length === 0) {
      throw new ServiceUnavailableException(
        'SCRAPER_ADMIN_EMAILS no está configurado; los endpoints de scraper están deshabilitados.',
      );
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: { user?: { email?: string | null } } }>();
    const user = request.auth?.user;

    if (!user) {
      throw new UnauthorizedException('Se requiere una sesión válida.');
    }

    // A guest has no email, so it can never be an administrator.
    const email = user.email?.trim().toLowerCase();

    if (!email || !allowed.includes(email)) {
      throw new ForbiddenException(
        'No tienes permisos de administrador para esta operación.',
      );
    }

    return true;
  }
}

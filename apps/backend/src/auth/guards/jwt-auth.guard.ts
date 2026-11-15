import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SESSION_COOKIE } from '../auth.config.js';
import { AuthService } from '../auth.service.js';
import type { AuthenticatedSession } from '../auth.service.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

/** Reads the session JWT from the cookie or the bearer header. */
export function extractSessionToken(request: Request): string | null {
  const cookie = request.cookies?.[SESSION_COOKIE];
  if (typeof cookie === 'string' && cookie.trim()) {
    return cookie.trim();
  }

  const header = request.headers?.authorization;
  if (!header) {
    return null;
  }

  const match = BEARER_PATTERN.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * Rejects requests without a valid, non-revoked session.
 *
 * The authenticated identity is derived **only** from the verified token and
 * exposed through `request.auth.user`; protected routes must never trust a
 * user id sent by the client.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthenticatedSession }>();
    const token = extractSessionToken(request);

    if (!token) {
      throw new UnauthorizedException('La sesión es obligatoria.');
    }

    const session = await this.auth.resolveSession(token);
    if (!session) {
      throw new UnauthorizedException('La sesión es inválida o expiró.');
    }

    request.auth = session;
    return true;
  }
}

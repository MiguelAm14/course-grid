import {
  ExecutionContext,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { AuthGuardAuthenticateOptions } from '@nestjs/passport';
import type { Request, Response } from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import {
  clearOAuthStateCookieOptions,
  isGoogleConfigured,
  loadAuthConfig,
  OAUTH_STATE_COOKIE,
  oauthStateCookieOptions,
} from '../auth.config.js';

/** Constant-time comparison that never throws on length mismatch. */
function safeEqual(received: string, expected: string): boolean {
  if (!received || !expected) {
    return false;
  }

  const receivedBuffer = Buffer.from(received, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

/**
 * Wraps the Google strategy with two extra safeguards:
 *
 * - fails closed (503) while Google credentials are not configured;
 * - protects the flow with a random `state` stored in an HttpOnly cookie,
 *   because the API does not use server-side sessions.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  private readonly logger = new Logger(GoogleAuthGuard.name);

  constructor(private readonly config: ConfigService) {
    super();
  }

  getAuthenticateOptions(
    context: ExecutionContext,
  ): AuthGuardAuthenticateOptions {
    const authConfig = loadAuthConfig(this.config);

    if (!isGoogleConfigured(authConfig)) {
      throw new ServiceUnavailableException(
        'GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET no están configurados.',
      );
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    if (this.isCallback(request)) {
      const expected = request.cookies?.[OAUTH_STATE_COOKIE];
      const received = request.query?.state;

      if (
        typeof expected !== 'string' ||
        typeof received !== 'string' ||
        !safeEqual(received, expected)
      ) {
        this.logger.warn('OAUTH_STATE_MISMATCH: state ausente o inválido.');
        response.clearCookie(
          OAUTH_STATE_COOKIE,
          clearOAuthStateCookieOptions(),
        );
        throw new UnauthorizedException('El state de OAuth no es válido.');
      }

      response.clearCookie(OAUTH_STATE_COOKIE, clearOAuthStateCookieOptions());

      return {
        failureRedirect: `${authConfig.frontendUrl}/?auth=oauth_failed`,
      };
    }

    const state = randomUUID();
    response.cookie(
      OAUTH_STATE_COOKIE,
      state,
      oauthStateCookieOptions(authConfig),
    );

    return { state, prompt: 'select_account' };
  }

  private isCallback(request: Request): boolean {
    const path =
      request.path || (request.originalUrl ?? '').split('?')[0] || '';

    return path.endsWith('/google/callback');
  }
}

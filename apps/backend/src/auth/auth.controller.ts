import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Logger,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthSessionResponse } from '@course-grid/shared';
import type { Request, Response } from 'express';
import type { User } from '../generated/prisma/client.js';
import {
  clearOAuthStateCookieOptions,
  clearSessionCookieOptions,
  loadAuthConfig,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  sessionCookieOptions,
} from './auth.config.js';
import { AuthService, NotAGuestError, toAuthUser } from './auth.service.js';
import type { AuthenticatedSession } from './auth.service.js';
import { GuestLimiter } from './guest-limiter.js';
import { CurrentSession } from './decorators/current-user.decorator.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { extractSessionToken, JwtAuthGuard } from './guards/jwt-auth.guard.js';

/** Masks an address to its first two octets (guest debug log only). */
function maskAddress(address: string): string {
  const parts = address.replace(/^::ffff:/, '').split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.x.x` : 'non-ipv4';
}

/** Google OAuth login, guest sessions, session inspection and logout. */
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly guestLimiter: GuestLimiter,
  ) {}

  /** Sets the session cookie; a guest's lives `GUEST_SESSION_DAYS`. */
  private async startSession(
    response: Response,
    user: { id: string; tokenVersion: number },
    isGuest: boolean,
  ): Promise<Date> {
    const authConfig = loadAuthConfig(this.config);
    const session = await this.auth.issueSession(
      user,
      isGuest
        ? { expiresInSeconds: authConfig.guestSessionDays * 24 * 60 * 60 }
        : {},
    );
    response.cookie(
      SESSION_COOKIE,
      session.token,
      sessionCookieOptions(authConfig, session.expiresAt),
    );

    return session.expiresAt;
  }

  /** Redirects to Google; the guard handles the response. */
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleLogin(): void {
    // Passport writes the redirect.
  }

  /** Exchanges the Google profile for a session cookie and returns to the SPA. */
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(
    @Req() request: Request & { user?: User },
    @Res() response: Response,
  ): Promise<void> {
    const authConfig = loadAuthConfig(this.config);
    const user = request.user;

    if (!user) {
      response.redirect(
        HttpStatus.FOUND,
        `${authConfig.frontendUrl}/?auth=oauth_failed`,
      );
      return;
    }

    const session = await this.auth.issueSession(user);
    response.cookie(
      SESSION_COOKIE,
      session.token,
      sessionCookieOptions(authConfig, session.expiresAt),
    );
    response.clearCookie(OAUTH_STATE_COOKIE, clearOAuthStateCookieOptions());
    response.redirect(HttpStatus.FOUND, `${authConfig.frontendUrl}/`);
  }

  /**
   * Returns the user and expiration of the current session. A guest that was
   * last seen over an hour ago gets a fresh 15-day cookie (sliding session).
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    let expiresAt = session.expiresAt;

    if (session.user.isGuest && (await this.auth.touchGuest(session.user.id))) {
      const version = await this.auth.tokenVersionOf(session.user.id);
      if (version !== null) {
        expiresAt = await this.startSession(
          response,
          { id: session.user.id, tokenVersion: version },
          true,
        );
      }
    }

    return { user: session.user, expiresAt: expiresAt.toISOString() };
  }

  /** Creates an anonymous guest and its session, or reuses a valid session. */
  @Post('guest')
  async startGuest(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    const token = extractSessionToken(request);
    const existing = token ? await this.auth.resolveSession(token) : null;

    if (existing) {
      response.status(HttpStatus.OK);
      return {
        user: existing.user,
        expiresAt: existing.expiresAt.toISOString(),
      };
    }

    const authConfig = loadAuthConfig(this.config);
    const address = request.ip ?? 'unknown';
    if (authConfig.guestDebugIp) {
      this.logger.log(`Guest address seen: ${maskAddress(address)}`);
    }

    if (!this.guestLimiter.tryAcquire(address, authConfig.guestLimitPerHour)) {
      throw new HttpException(
        {
          message:
            'Se crearon muchas cuentas de invitado desde esta red. Espera unos minutos o entra con Google.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const guest = await this.auth.createGuest();
    const expiresAt = await this.startSession(response, guest, true);
    response.status(HttpStatus.CREATED);

    return {
      user: toAuthUser(guest),
      expiresAt: expiresAt.toISOString(),
    };
  }

  /** Leaves guest mode: deletes the guest and everything it stored. */
  @Delete('guest')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async leaveGuest(
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    try {
      await this.auth.deleteGuest(session.user.id);
    } catch (error) {
      if (error instanceof NotAGuestError) {
        throw new ForbiddenException(error.message);
      }
      throw error;
    }

    response.clearCookie(SESSION_COOKIE, clearSessionCookieOptions());
  }

  /**
   * Invalidates the current session.
   *
   * The guard is intentionally omitted: an expired token must still be able to
   * clear its cookie. The endpoint is idempotent.
   */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = extractSessionToken(request);
    const session = token ? await this.auth.resolveSession(token) : null;

    if (session) {
      await this.auth.logout(session.user.id);
    }

    response.clearCookie(SESSION_COOKIE, clearSessionCookieOptions());
  }
}

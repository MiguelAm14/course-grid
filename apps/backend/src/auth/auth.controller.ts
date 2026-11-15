import {
  Controller,
  Get,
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
import { AuthService } from './auth.service.js';
import type { AuthenticatedSession } from './auth.service.js';
import { CurrentSession } from './decorators/current-user.decorator.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { extractSessionToken, JwtAuthGuard } from './guards/jwt-auth.guard.js';

/** Google OAuth login, session inspection and logout. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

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
    response.redirect(HttpStatus.FOUND, `${authConfig.frontendUrl}/profile`);
  }

  /** Returns the user and expiration of the current session. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentSession() session: AuthenticatedSession): AuthSessionResponse {
    return {
      user: session.user,
      expiresAt: session.expiresAt.toISOString(),
    };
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

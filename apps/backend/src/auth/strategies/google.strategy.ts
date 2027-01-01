import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-google-oauth20';
import type { Profile } from 'passport-google-oauth20';
import type { Request } from 'express';
import { loadAuthConfig } from '../auth.config.js';
import { extractSessionToken } from '../guards/jwt-auth.guard.js';
import {
  AuthService,
  EmailConflictError,
  InvalidGoogleProfileError,
} from '../auth.service.js';
import type { GoogleProfileInput, GoogleSignIn } from '../auth.service.js';

/** Converts a Passport profile into the input consumed by `AuthService`. */
export function mapGoogleProfile(profile: Profile): GoogleProfileInput {
  return {
    googleId: profile.id,
    email: profile.emails?.[0]?.value ?? '',
    name: profile.displayName ?? '',
    photoUrl: profile.photos?.[0]?.value ?? null,
  };
}

/** Google OAuth 2.0 strategy backed by `passport-google-oauth20`. */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  private readonly logger = new Logger(GoogleStrategy.name);

  constructor(
    config: ConfigService,
    private readonly auth: AuthService,
  ) {
    const authConfig = loadAuthConfig(config);

    super({
      clientID: authConfig.googleClientId ?? 'not-configured',
      clientSecret: authConfig.googleClientSecret ?? 'not-configured',
      callbackURL: authConfig.googleCallbackUrl,
      scope: ['email', 'profile'],
      passReqToCallback: true,
    });
  }

  async validate(
    request: Request,
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<GoogleSignIn | false> {
    try {
      return await this.auth.signInWithGoogle(
        mapGoogleProfile(profile),
        await this.guestIdOf(request),
      );
    } catch (error) {
      if (error instanceof EmailConflictError) {
        this.logger.warn(
          'EMAIL_CONFLICT: el correo ya pertenece a otra cuenta.',
        );
        return false;
      }

      if (error instanceof InvalidGoogleProfileError) {
        this.logger.warn('OAUTH_FAILED: perfil de Google incompleto.');
        return false;
      }

      throw error;
    }
  }

  /** Id of the guest whose session started this sign-in, if any. */
  private async guestIdOf(request: Request): Promise<string | null> {
    const token = extractSessionToken(request);
    const session = token ? await this.auth.resolveSession(token) : null;

    return session?.user.isGuest ? session.user.id : null;
  }
}

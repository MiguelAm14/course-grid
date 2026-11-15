import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-google-oauth20';
import type { Profile } from 'passport-google-oauth20';
import { loadAuthConfig } from '../auth.config.js';
import {
  AuthService,
  EmailConflictError,
  InvalidGoogleProfileError,
} from '../auth.service.js';
import type { GoogleProfileInput } from '../auth.service.js';
import type { User } from '../../generated/prisma/client.js';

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
    });
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<User | false> {
    try {
      return await this.auth.validateGoogleUser(mapGoogleProfile(profile));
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
}

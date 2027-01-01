import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { loadAuthConfig } from './auth.config.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { GuestLimiter } from './guest-limiter.js';
import { GoogleStrategy } from './strategies/google.strategy.js';

/** Google OAuth, JWT sessions and route protection. */
@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const authConfig = loadAuthConfig(config);

        return {
          secret: authConfig.jwtSecret,
          signOptions: {
            expiresIn: Math.floor(authConfig.sessionTtlMs / 1000),
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    GuestLimiter,
    GoogleStrategy,
    GoogleAuthGuard,
    JwtAuthGuard,
  ],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}

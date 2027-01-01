import { ConfigService } from '@nestjs/config';
import type { CookieOptions } from 'express';

/** Name of the HttpOnly cookie that carries the session JWT. */
export const SESSION_COOKIE = 'cg_session';

/** Name of the short-lived cookie that protects the OAuth callback. */
export const OAUTH_STATE_COOKIE = 'cg_oauth_state';

/** Path shared by the Google OAuth endpoints. */
export const OAUTH_STATE_PATH = '/api/auth';

/** How long the OAuth `state` cookie stays valid. */
export const OAUTH_STATE_TTL_MS = 5 * 60 * 1000;

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';
const DEFAULT_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback';
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_GUEST_SESSION_DAYS = 15;
const DEFAULT_GUEST_LIMIT_PER_HOUR = 30;

const DURATION_FACTORS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

/** Runtime configuration for Google OAuth and JWT sessions. */
export interface AuthConfig {
  googleClientId: string | null;
  googleClientSecret: string | null;
  googleCallbackUrl: string;
  jwtSecret: string;
  /** Session lifetime in milliseconds, parsed from `JWT_EXPIRES_IN`. */
  sessionTtlMs: number;
  frontendUrl: string;
  cookieSecure: boolean;
  /** Guest session lifetime and inactivity limit, in days. */
  guestSessionDays: number;
  /** Guests one address may create per hour. */
  guestLimitPerHour: number;
  /** Logs the (masked) address the limiter saw, to set `TRUST_PROXY`. */
  guestDebugIp: boolean;
}

/** Parses durations such as `7d`, `12h`, `30m` or `500ms`. */
export function parseDurationMs(
  value: string | undefined,
  fallbackMs: number,
): number {
  if (!value) {
    return fallbackMs;
  }

  const match = /^(\d+)\s*(ms|s|m|h|d)$/i.exec(value.trim());
  if (!match) {
    return fallbackMs;
  }

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    return fallbackMs;
  }

  return amount * DURATION_FACTORS[match[2].toLowerCase()];
}

function toBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
}

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value?.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeUrl(value: string | undefined, fallback: string): string {
  const url = value?.trim() || fallback;
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

/** Reads the auth settings from the environment. */
export function loadAuthConfig(config: ConfigService): AuthConfig {
  const jwtSecret = config.get<string>('JWT_SECRET')?.trim();
  if (!jwtSecret) {
    throw new Error(
      'JWT_SECRET is required to sign authentication sessions. Add it to apps/backend/.env.',
    );
  }

  return {
    googleClientId: config.get<string>('GOOGLE_CLIENT_ID')?.trim() || null,
    googleClientSecret:
      config.get<string>('GOOGLE_CLIENT_SECRET')?.trim() || null,
    googleCallbackUrl: normalizeUrl(
      config.get<string>('GOOGLE_CALLBACK_URL'),
      DEFAULT_CALLBACK_URL,
    ),
    jwtSecret,
    sessionTtlMs: parseDurationMs(
      config.get<string>('JWT_EXPIRES_IN'),
      DEFAULT_SESSION_TTL_MS,
    ),
    frontendUrl: normalizeUrl(
      config.get<string>('FRONTEND_URL'),
      DEFAULT_FRONTEND_URL,
    ),
    cookieSecure: toBoolean(
      config.get<string>('COOKIE_SECURE'),
      config.get<string>('NODE_ENV') === 'production',
    ),
    guestSessionDays: toPositiveInt(
      config.get<string>('GUEST_SESSION_DAYS'),
      DEFAULT_GUEST_SESSION_DAYS,
    ),
    guestLimitPerHour: toPositiveInt(
      config.get<string>('GUEST_LIMIT_PER_HOUR'),
      DEFAULT_GUEST_LIMIT_PER_HOUR,
    ),
    guestDebugIp: toBoolean(config.get<string>('GUEST_DEBUG_IP'), false),
  };
}

/** Google is usable only with real credentials (not empty or placeholders). */
export function isGoogleConfigured(config: AuthConfig): boolean {
  const placeholders = ['your-google-client-id', 'your-google-client-secret'];

  return Boolean(
    config.googleClientId &&
    config.googleClientSecret &&
    !placeholders.includes(config.googleClientId) &&
    !placeholders.includes(config.googleClientSecret),
  );
}

/** Cookie used to keep the JWT session in the browser. */
export function sessionCookieOptions(
  config: AuthConfig,
  expiresAt: Date,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    expires: expiresAt,
  };
}

/** Short-lived cookie that stores the OAuth `state` value. */
export function oauthStateCookieOptions(config: AuthConfig): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: OAUTH_STATE_PATH,
    maxAge: OAUTH_STATE_TTL_MS,
  };
}

/** Options that remove the session cookie. */
export function clearSessionCookieOptions(): CookieOptions {
  return { path: '/' };
}

/** Options that remove the OAuth state cookie. */
export function clearOAuthStateCookieOptions(): CookieOptions {
  return { path: OAUTH_STATE_PATH };
}

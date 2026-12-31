import { ConfigService } from '@nestjs/config';

/** Runtime configuration for scraping and cache behavior. */
export interface ScraperConfig {
  /** Emails allowed to manage the scraper endpoints (normalized). */
  adminEmails: string[];
  /** Hours a successful catalog snapshot stays valid. */
  cacheTtlHours: number;
  /** Whether the automatic refresh job is enabled. */
  refreshEnabled: boolean;
  /** Attempts per HTTP request (including the first one). */
  retryAttempts: number;
  /** Minutes after which a RUNNING run is considered orphaned. */
  staleRunMinutes: number;
  /**
   * Shared secret that lets a scheduled job refresh the catalog without a
   * session (`X-Refresh-Key`). Null when unset or too short.
   */
  refreshKey: string | null;
  /** Base pause between two portal requests, in seconds. */
  portalGapSeconds: number;
  /** Random ± variation of that pause, in seconds. */
  portalJitterSeconds: number;
}

/** Shortest refresh key accepted; a shorter one disables the key. */
export const MIN_REFRESH_KEY_LENGTH = 32;

const DEFAULTS = {
  cacheTtlHours: 24,
  refreshEnabled: true,
  retryAttempts: 3,
  staleRunMinutes: 15,
  portalGapSeconds: 30,
  portalJitterSeconds: 10,
} as const;

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function toNonNegativeInt(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

/** Gap and jitter must be non-negative with jitter not above the gap. */
function toPortalPacing(
  gap: string | undefined,
  jitter: string | undefined,
): { gap: number; jitter: number } {
  const parsedGap = toNonNegativeInt(gap) ?? DEFAULTS.portalGapSeconds;
  const parsedJitter = toNonNegativeInt(jitter) ?? DEFAULTS.portalJitterSeconds;
  return parsedJitter <= parsedGap
    ? { gap: parsedGap, jitter: parsedJitter }
    : { gap: DEFAULTS.portalGapSeconds, jitter: DEFAULTS.portalJitterSeconds };
}

function toBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
}

/** Parses a comma-separated list of emails, normalizing to lowercase. */
function parseEmails(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes('@'));
}

function toRefreshKey(value: string | undefined): string | null {
  const key = value?.trim() ?? '';
  return key.length >= MIN_REFRESH_KEY_LENGTH ? key : null;
}

/** Reads the scraper settings from the environment with safe defaults. */
export function loadScraperConfig(config: ConfigService): ScraperConfig {
  const pacing = toPortalPacing(
    config.get<string>('SCRAPER_PORTAL_GAP_SECONDS'),
    config.get<string>('SCRAPER_PORTAL_JITTER_SECONDS'),
  );

  return {
    adminEmails: parseEmails(config.get<string>('SCRAPER_ADMIN_EMAILS')),
    cacheTtlHours: toPositiveInt(
      config.get<string>('SCRAPER_CACHE_TTL_HOURS'),
      DEFAULTS.cacheTtlHours,
    ),
    refreshEnabled: toBoolean(
      config.get<string>('SCRAPER_REFRESH_ENABLED'),
      DEFAULTS.refreshEnabled,
    ),
    retryAttempts: toPositiveInt(
      config.get<string>('SCRAPER_RETRY_ATTEMPTS'),
      DEFAULTS.retryAttempts,
    ),
    staleRunMinutes: toPositiveInt(
      config.get<string>('SCRAPER_STALE_RUN_MINUTES'),
      DEFAULTS.staleRunMinutes,
    ),
    refreshKey: toRefreshKey(config.get<string>('SCRAPER_REFRESH_KEY')),
    portalGapSeconds: pacing.gap,
    portalJitterSeconds: pacing.jitter,
  };
}

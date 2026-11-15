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
}

const DEFAULTS = {
  cacheTtlHours: 24,
  refreshEnabled: true,
  retryAttempts: 3,
  staleRunMinutes: 15,
} as const;

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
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

/** Reads the scraper settings from the environment with safe defaults. */
export function loadScraperConfig(config: ConfigService): ScraperConfig {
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
  };
}

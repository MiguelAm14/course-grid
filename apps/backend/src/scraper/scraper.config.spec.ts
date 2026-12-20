import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { loadScraperConfig, MIN_REFRESH_KEY_LENGTH } from './scraper.config.js';

function load(env: Record<string, string>) {
  return loadScraperConfig(new ConfigService(env));
}

describe('loadScraperConfig: refresh key', () => {
  it('reads and trims SCRAPER_REFRESH_KEY', () => {
    const key = 'a'.repeat(MIN_REFRESH_KEY_LENGTH);

    expect(load({ SCRAPER_REFRESH_KEY: `  ${key}  ` }).refreshKey).toBe(key);
  });

  it('is null when the variable is missing or blank', () => {
    expect(load({}).refreshKey).toBeNull();
    expect(load({ SCRAPER_REFRESH_KEY: '   ' }).refreshKey).toBeNull();
  });

  it('is null when the key is shorter than the minimum', () => {
    expect(
      load({ SCRAPER_REFRESH_KEY: 'a'.repeat(MIN_REFRESH_KEY_LENGTH - 1) })
        .refreshKey,
    ).toBeNull();
  });

  it('requires at least 32 characters', () => {
    expect(MIN_REFRESH_KEY_LENGTH).toBe(32);
  });
});

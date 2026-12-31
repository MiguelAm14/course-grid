import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PORTAL_BLOCK_WINDOW_MS } from './constants.js';
import { ScrapeError } from './scrape-error.js';
import { loadScraperConfig } from './scraper.config.js';

/**
 * Gate for every request to the portal (spec 010, FR-006/FR-007/FR-008).
 *
 * - Only one portal request runs at a time.
 * - Two requests are at least `gap ± jitter` seconds apart, measured from the
 *   end of the previous one, whatever triggered them.
 * - After a `PORTAL_BLOCKED` the portal is left alone for six hours.
 *
 * The state lives in memory: the backend runs a single instance.
 */
@Injectable()
export class PortalPacer {
  private readonly logger = new Logger(PortalPacer.name);
  private readonly gapMs: number;
  private readonly jitterMs: number;
  private tail: Promise<unknown> = Promise.resolve();
  private lastEndedAt: number | null = null;
  private blockedUntil = 0;

  /** Replaceable in tests. */
  now: () => number = () => Date.now();
  sleep: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  random: () => number = () => Math.random();

  constructor(config: ConfigService) {
    const settings = loadScraperConfig(config);
    this.gapMs = settings.portalGapSeconds * 1000;
    this.jitterMs = settings.portalJitterSeconds * 1000;
  }

  /** Runs `fn` when it is its turn and the pause has passed. */
  run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.tail.then(() => this.execute(fn));
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.now() < this.blockedUntil) {
      throw new ScrapeError(
        'PORTAL_BLOCKED',
        'El portal bloqueó las peticiones; no se vuelve a pedir hasta ' +
          `${new Date(this.blockedUntil).toISOString()}.`,
      );
    }

    if (this.lastEndedAt !== null) {
      const jitter = (this.random() * 2 - 1) * this.jitterMs;
      const waitMs = this.lastEndedAt + this.gapMs + jitter - this.now();

      if (waitMs > 0) {
        this.logger.debug(
          `Waiting ${Math.round(waitMs)} ms before the portal.`,
        );
        await this.sleep(waitMs);
      }
    }

    try {
      return await fn();
    } catch (error) {
      if (error instanceof ScrapeError && error.code === 'PORTAL_BLOCKED') {
        this.blockedUntil = this.now() + PORTAL_BLOCK_WINDOW_MS;
        this.logger.error(`Portal blocked the request: ${error.message}`);
      }
      throw error;
    } finally {
      this.lastEndedAt = this.now();
    }
  }
}

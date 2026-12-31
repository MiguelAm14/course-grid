import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { type AxiosInstance } from 'axios';
import { isRetryableHttpError, withRetry } from '../common/with-retry.js';
import {
  BROWSER_ACCEPT,
  BROWSER_USER_AGENT,
  REQUEST_TIMEOUT_MS,
} from './constants.js';
import { PortalPacer } from './portal-pacer.js';
import { ScrapeError } from './scrape-error.js';
import { loadScraperConfig } from './scraper.config.js';

const CHALLENGE_MARKERS =
  /cf-chl|challenge-platform|cf_chl_opt|<title>\s*just a moment/i;

/** True for Cloudflare's traffic check page, which has no timetable grid. */
export function isChallengePage(body: unknown): boolean {
  return (
    typeof body === 'string' &&
    CHALLENGE_MARKERS.test(body) &&
    !body.includes('tablaHorarios')
  );
}

function blocked(detail: string): ScrapeError {
  return new ScrapeError(
    'PORTAL_BLOCKED',
    `El portal bloqueó la petición (${detail}); no se reintenta.`,
  );
}

/**
 * Downloads pages from the school portal with browser headers. Every request
 * goes through the {@link PortalPacer}. Transient failures (timeouts, 5xx) are
 * retried with exponential backoff; a block (403, 429 or a traffic check page)
 * is never retried.
 */
@Injectable()
export class PortalClient {
  private readonly http: AxiosInstance;
  private readonly retryAttempts: number;
  private readonly logger = new Logger(PortalClient.name);

  constructor(
    config: ConfigService,
    private readonly pacer: PortalPacer,
  ) {
    this.http = axios.create({
      timeout: REQUEST_TIMEOUT_MS,
      responseType: 'text',
      maxRedirects: 5,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: BROWSER_ACCEPT,
        'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8',
      },
    });

    this.retryAttempts = loadScraperConfig(config).retryAttempts;
  }

  /** Returns the HTML body of a GET request. */
  async getHtml(url: string): Promise<string> {
    return withRetry(() => this.pacer.run(() => this.attempt(url)), {
      attempts: this.retryAttempts,
      shouldRetry: (error) =>
        !(error instanceof ScrapeError) && isRetryableHttpError(error),
      onRetry: ({ attempt, delayMs }) => {
        this.logger.warn(
          `Transient scraper failure; retrying in ${delayMs} ms ` +
            `(attempt ${attempt + 1}/${this.retryAttempts})`,
        );
      },
    });
  }

  private async attempt(url: string): Promise<string> {
    let response;

    try {
      response = await this.http.get<string>(url);
    } catch (error) {
      const failed = (
        error as { response?: { status?: number; data?: unknown } }
      ).response;

      if (failed?.status === 403 || failed?.status === 429) {
        throw blocked(`HTTP ${failed.status}`);
      }
      if (isChallengePage(failed?.data)) {
        throw blocked('página de verificación');
      }
      throw error;
    }

    if (isChallengePage(response.data)) {
      throw blocked('página de verificación');
    }

    return response.data;
  }
}

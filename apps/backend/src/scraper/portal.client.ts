import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { type AxiosInstance } from 'axios';
import { withRetry } from '../common/with-retry.js';
import {
  BROWSER_ACCEPT,
  BROWSER_USER_AGENT,
  REQUEST_TIMEOUT_MS,
} from './constants.js';
import { loadScraperConfig } from './scraper.config.js';

/**
 * Downloads pages from the school portal with browser headers. Transient
 * failures (timeouts, 5xx, 429) are retried with exponential backoff.
 */
@Injectable()
export class PortalClient {
  private readonly http: AxiosInstance;
  private readonly retryAttempts: number;
  private readonly logger = new Logger(PortalClient.name);

  constructor(config: ConfigService) {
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
    const response = await withRetry(() => this.http.get<string>(url), {
      attempts: this.retryAttempts,
      onRetry: ({ attempt, delayMs }) => {
        this.logger.warn(
          `Transient scraper failure; retrying in ${delayMs} ms ` +
            `(attempt ${attempt + 1}/${this.retryAttempts})`,
        );
      },
    });
    return response.data;
  }
}

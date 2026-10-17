import { Injectable } from '@nestjs/common';
import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import {
  BROWSER_ACCEPT,
  BROWSER_USER_AGENT,
  REQUEST_TIMEOUT_MS,
} from './constants.js';

/** In-memory cookie store kept for a single scrape (GET -> POST) exchange. */
export type CookieJar = Map<string, string>;

export interface ScrapeResponse {
  html: string;
  cookies: CookieJar;
}

/**
 * Thin axios wrapper for ASP.NET Web Forms. It is stateless: the cookie jar is
 * passed in by the caller so concurrent scrapes never share session state.
 */
@Injectable()
export class AspNetFormClient {
  private readonly http: AxiosInstance;

  constructor() {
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
  }

  async get(
    url: string,
    cookies: CookieJar = new Map(),
  ): Promise<ScrapeResponse> {
    const response = await this.http.get<string>(url, {
      headers: this.cookieHeader(cookies),
    });
    this.absorbCookies(response, cookies);
    return { html: response.data, cookies };
  }

  async postForm(
    url: string,
    form: Record<string, string>,
    cookies: CookieJar = new Map(),
  ): Promise<ScrapeResponse> {
    const body = new URLSearchParams(form).toString();
    const response = await this.http.post<string>(url, body, {
      headers: {
        ...this.cookieHeader(cookies),
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: url,
        Origin: new URL(url).origin,
      },
    });
    this.absorbCookies(response, cookies);
    return { html: response.data, cookies };
  }

  private cookieHeader(cookies: CookieJar): Record<string, string> {
    if (cookies.size === 0) {
      return {};
    }
    const value = [...cookies]
      .map(([name, val]) => `${name}=${val}`)
      .join('; ');
    return { Cookie: value };
  }

  private absorbCookies(response: AxiosResponse, cookies: CookieJar): void {
    const setCookie = response.headers['set-cookie'];
    if (!setCookie) {
      return;
    }
    for (const raw of setCookie) {
      const [pair] = raw.split(';');
      const separator = pair.indexOf('=');
      if (separator < 1) {
        continue;
      }
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      cookies.set(name, value);
    }
  }
}

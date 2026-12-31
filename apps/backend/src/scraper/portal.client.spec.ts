import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
const create = vi.hoisted(() => vi.fn(() => http));

vi.mock('axios', () => ({ default: { create } }));

import { PortalClient } from './portal.client.js';

const okResponse = { data: '<html></html>', headers: {} };

function httpError(status: number, message = `HTTP ${status}`): Error {
  return Object.assign(new Error(message), {
    isAxiosError: true,
    response: { status },
  });
}

describe('PortalClient', () => {
  let config: ConfigService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    create.mockReturnValue(http);
    config = new ConfigService({ SCRAPER_RETRY_ATTEMPTS: '2' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the HTML body of the page', async () => {
    http.get.mockResolvedValueOnce(okResponse);

    const client = new PortalClient(config);

    await expect(client.getHtml('https://portal.test/?plan=1')).resolves.toBe(
      '<html></html>',
    );
    expect(http.get).toHaveBeenCalledWith('https://portal.test/?plan=1');
  });

  it('retries a 503 and returns the next response', async () => {
    http.get
      .mockRejectedValueOnce(httpError(503, 'unavailable'))
      .mockResolvedValueOnce(okResponse);

    const client = new PortalClient(config);
    const request = client.getHtml('https://portal.test');

    await vi.advanceTimersByTimeAsync(1_000);
    await expect(request).resolves.toBe('<html></html>');
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it('retries a timeout without a response', async () => {
    http.get.mockRejectedValueOnce(
      Object.assign(new Error('timeout'), {
        isAxiosError: true,
        code: 'ETIMEDOUT',
      }),
    );
    http.get.mockResolvedValueOnce(okResponse);

    const client = new PortalClient(config);
    const request = client.getHtml('https://portal.test');

    await vi.advanceTimersByTimeAsync(1_000);
    await expect(request).resolves.toBe('<html></html>');
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 400 response', async () => {
    http.get.mockRejectedValue(httpError(400, 'bad request'));

    const client = new PortalClient(config);

    await expect(client.getHtml('https://portal.test')).rejects.toThrow(
      'bad request',
    );
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it('throws the last error after exhausting the attempts', async () => {
    http.get.mockRejectedValue(httpError(503, 'still down'));

    const client = new PortalClient(config);
    const request = client.getHtml('https://portal.test');
    const assertion = expect(request).rejects.toThrow('still down');

    await vi.advanceTimersByTimeAsync(1_000);
    await assertion;
    expect(http.get).toHaveBeenCalledTimes(2);
  });
});

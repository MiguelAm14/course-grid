import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
const create = vi.hoisted(() => vi.fn(() => http));

vi.mock('axios', () => ({ default: { create } }));

import { PortalClient } from './portal.client.js';
import { PortalPacer } from './portal-pacer.js';

const okResponse = { data: '<html></html>', headers: {} };

function httpError(status: number, message = `HTTP ${status}`): Error {
  return Object.assign(new Error(message), {
    isAxiosError: true,
    response: { status },
  });
}

describe('PortalClient', () => {
  let config: ConfigService;
  let pacer: PortalPacer;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    create.mockReturnValue(http);
    config = new ConfigService({
      SCRAPER_RETRY_ATTEMPTS: '2',
      SCRAPER_PORTAL_GAP_SECONDS: '0',
      SCRAPER_PORTAL_JITTER_SECONDS: '0',
    });
    pacer = new PortalPacer(config);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the HTML body of the page', async () => {
    http.get.mockResolvedValueOnce(okResponse);

    const client = new PortalClient(config, pacer);

    await expect(client.getHtml('https://portal.test/?plan=1')).resolves.toBe(
      '<html></html>',
    );
    expect(http.get).toHaveBeenCalledWith('https://portal.test/?plan=1');
  });

  it('retries a 503 and returns the next response', async () => {
    http.get
      .mockRejectedValueOnce(httpError(503, 'unavailable'))
      .mockResolvedValueOnce(okResponse);

    const client = new PortalClient(config, pacer);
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

    const client = new PortalClient(config, pacer);
    const request = client.getHtml('https://portal.test');

    await vi.advanceTimersByTimeAsync(1_000);
    await expect(request).resolves.toBe('<html></html>');
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 400 response', async () => {
    http.get.mockRejectedValue(httpError(400, 'bad request'));

    const client = new PortalClient(config, pacer);

    await expect(client.getHtml('https://portal.test')).rejects.toThrow(
      'bad request',
    );
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it('throws the last error after exhausting the attempts', async () => {
    http.get.mockRejectedValue(httpError(503, 'still down'));

    const client = new PortalClient(config, pacer);
    const request = client.getHtml('https://portal.test');
    const assertion = expect(request).rejects.toThrow('still down');

    await vi.advanceTimersByTimeAsync(1_000);
    await assertion;
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  describe('blocks', () => {
    const blockedCases: Array<[string, () => void]> = [
      ['a 403', () => http.get.mockRejectedValue(httpError(403))],
      ['a 429', () => http.get.mockRejectedValue(httpError(429))],
      [
        'a 503 challenge page',
        () =>
          http.get.mockRejectedValue(
            Object.assign(httpError(503), {
              response: {
                status: 503,
                data: '<script src="/cdn-cgi/challenge-platform/x"></script>',
              },
            }),
          ),
      ],
      [
        'a 200 challenge page',
        () =>
          http.get.mockResolvedValue({
            data: '<html><title>Just a moment...</title><div id="cf-chl-x"></div></html>',
            headers: {},
          }),
      ],
    ];

    it.each(blockedCases)(
      'raises PORTAL_BLOCKED once on %s',
      async (_, arrange) => {
        arrange();
        const client = new PortalClient(config, pacer);

        await expect(
          client.getHtml('https://portal.test'),
        ).rejects.toMatchObject({
          code: 'PORTAL_BLOCKED',
        });
        expect(http.get).toHaveBeenCalledTimes(1);
      },
    );

    it('does not take the timetable page for a challenge', async () => {
      http.get.mockResolvedValue({
        data: '<table id="tablaHorarios"></table> cf-chl',
        headers: {},
      });
      const client = new PortalClient(config, pacer);

      await expect(client.getHtml('https://portal.test')).resolves.toContain(
        'tablaHorarios',
      );
    });

    it('leaves the portal alone after a block', async () => {
      http.get.mockRejectedValue(httpError(403));
      const client = new PortalClient(config, pacer);

      await expect(client.getHtml('https://portal.test')).rejects.toThrow();
      await expect(client.getHtml('https://portal.test')).rejects.toMatchObject(
        {
          code: 'PORTAL_BLOCKED',
        },
      );
      expect(http.get).toHaveBeenCalledTimes(1);
    });
  });
});

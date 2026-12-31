import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTAL_BLOCK_WINDOW_MS } from './constants.js';
import { PortalPacer } from './portal-pacer.js';
import { ScrapeError } from './scrape-error.js';

describe('PortalPacer', () => {
  let clock: number;
  let random: number;
  let sleeps: number[];
  let pacer: PortalPacer;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    clock = 1_000_000;
    random = 0.5;
    sleeps = [];
    pacer = new PortalPacer(new ConfigService({}));
    pacer.now = () => clock;
    pacer.random = () => random;
    pacer.sleep = (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    };
  });

  it('does not wait for the first request', async () => {
    await expect(pacer.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
    expect(sleeps).toEqual([]);
  });

  it('waits 30 s between requests, measured from the end of the last one', async () => {
    await pacer.run(() => Promise.resolve(1));
    clock += 5_000; // 5 s pass before the next call
    await pacer.run(() => Promise.resolve(2));

    expect(sleeps).toEqual([25_000]);
  });

  it('varies the pause by up to ±10 s', async () => {
    await pacer.run(() => Promise.resolve(1));

    random = 0; // shortest: 30 s − 10 s
    await pacer.run(() => Promise.resolve(2));
    random = 1; // longest: 30 s + 10 s
    await pacer.run(() => Promise.resolve(3));

    expect(sleeps).toEqual([20_000, 40_000]);
  });

  it('never runs two requests at the same time', async () => {
    let running = 0;
    let maxRunning = 0;
    const task = async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await Promise.resolve();
      running -= 1;
    };

    await Promise.all([pacer.run(task), pacer.run(task), pacer.run(task)]);

    expect(maxRunning).toBe(1);
    expect(sleeps).toHaveLength(2);
  });

  it('keeps going after a failed request', async () => {
    await expect(
      pacer.run(() => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
    await expect(pacer.run(() => Promise.resolve('next'))).resolves.toBe(
      'next',
    );
  });

  it('refuses every request for six hours after a block', async () => {
    const blocked = new ScrapeError('PORTAL_BLOCKED', 'HTTP 403');
    await expect(pacer.run(() => Promise.reject(blocked))).rejects.toBe(
      blocked,
    );

    const fn = vi.fn().mockResolvedValue('ok');
    await expect(pacer.run(fn)).rejects.toMatchObject({
      code: 'PORTAL_BLOCKED',
    });
    expect(fn).not.toHaveBeenCalled();

    clock += PORTAL_BLOCK_WINDOW_MS + 1;
    await expect(pacer.run(fn)).resolves.toBe('ok');
  });

  it('falls back to 30 ± 10 s when the settings are invalid', async () => {
    pacer = new PortalPacer(
      new ConfigService({
        SCRAPER_PORTAL_GAP_SECONDS: '5',
        SCRAPER_PORTAL_JITTER_SECONDS: '9',
      }),
    );
    pacer.now = () => clock;
    pacer.random = () => 0.5;
    pacer.sleep = (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    };

    await pacer.run(() => Promise.resolve(1));
    await pacer.run(() => Promise.resolve(2));

    expect(sleeps).toEqual([30_000]);
  });
});

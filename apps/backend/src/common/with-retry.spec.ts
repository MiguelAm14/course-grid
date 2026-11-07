import { describe, expect, it, vi } from 'vitest';
import { isRetryableHttpError, withRetry } from './with-retry.js';

function httpError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status },
  });
}

function networkError(code: string): Error {
  return Object.assign(new Error(code), { isAxiosError: true, code });
}

describe('isRetryableHttpError', () => {
  it('retries 429 and 5xx responses', () => {
    expect(isRetryableHttpError(httpError(429))).toBe(true);
    expect(isRetryableHttpError(httpError(500))).toBe(true);
    expect(isRetryableHttpError(httpError(503))).toBe(true);
  });

  it('does not retry 4xx responses', () => {
    expect(isRetryableHttpError(httpError(400))).toBe(false);
    expect(isRetryableHttpError(httpError(404))).toBe(false);
  });

  it('retries timeouts and network failures without a response', () => {
    expect(isRetryableHttpError(networkError('ETIMEDOUT'))).toBe(true);
    expect(isRetryableHttpError(networkError('ECONNRESET'))).toBe(true);
  });

  it('ignores non-error values', () => {
    expect(isRetryableHttpError(null)).toBe(false);
    expect(isRetryableHttpError('boom')).toBe(false);
  });
});

describe('withRetry', () => {
  const sleep = () => vi.fn().mockResolvedValue(undefined);

  it('returns the first successful result without sleeping', async () => {
    const wait = sleep();
    const operation = vi.fn().mockResolvedValue('ok');

    await expect(
      withRetry(operation, { sleep: wait, random: () => 0 }),
    ).resolves.toBe('ok');

    expect(operation).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it('retries a transient failure and succeeds', async () => {
    const wait = sleep();
    const operation = vi
      .fn()
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce('ok');

    await expect(
      withRetry(operation, { sleep: wait, random: () => 0 }),
    ).resolves.toBe('ok');

    expect(operation).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(150);
  });

  it('applies exponential backoff across attempts', async () => {
    const wait = sleep();
    const operation = vi
      .fn()
      .mockRejectedValueOnce(httpError(500))
      .mockRejectedValueOnce(httpError(500))
      .mockResolvedValueOnce('ok');

    await expect(
      withRetry(operation, { sleep: wait, random: () => 0 }),
    ).resolves.toBe('ok');

    expect(wait).toHaveBeenNthCalledWith(1, 150);
    expect(wait).toHaveBeenNthCalledWith(2, 300);
  });

  it('does not retry a permanent 4xx error', async () => {
    const wait = sleep();
    const operation = vi.fn().mockRejectedValue(httpError(400));

    await expect(
      withRetry(operation, { sleep: wait, random: () => 0 }),
    ).rejects.toThrow('HTTP 400');

    expect(operation).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it('throws the last error after exhausting the attempts', async () => {
    const wait = sleep();
    const operation = vi.fn().mockRejectedValue(httpError(503));

    await expect(
      withRetry(operation, { attempts: 2, sleep: wait, random: () => 0 }),
    ).rejects.toThrow('HTTP 503');

    expect(operation).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('honors a custom shouldRetry predicate', async () => {
    const wait = sleep();
    const operation = vi
      .fn()
      .mockRejectedValueOnce(new Error('retry me'))
      .mockResolvedValueOnce('ok');

    await expect(
      withRetry(operation, {
        sleep: wait,
        random: () => 0,
        shouldRetry: (error) =>
          error instanceof Error && error.message === 'retry me',
      }),
    ).resolves.toBe('ok');

    expect(operation).toHaveBeenCalledTimes(2);
  });
});

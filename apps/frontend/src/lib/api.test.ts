import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_URL,
  ApiError,
  apiFetch,
  buildLoginUrl,
  setUnauthorizedHandler,
} from './api';

function stubStatus(status: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({}),
    }),
  );
}

describe('api', () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('points at the local API by default', () => {
    expect(API_URL).toBe('http://localhost:3000/api');
  });

  it('builds the Google login URL', () => {
    expect(buildLoginUrl()).toBe('http://localhost:3000/api/auth/google');
  });

  it('notifies the unauthorized handler on 401 and still throws', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubStatus(401);

    await expect(apiFetch('/preferences')).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledWith('/preferences');
  });

  it('does not call the handler for other errors', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubStatus(500);

    await expect(apiFetch('/preferences')).rejects.toMatchObject({ status: 500 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('only throws on 401 when no handler is registered', async () => {
    stubStatus(401);

    await expect(apiFetch('/preferences')).rejects.toMatchObject({ status: 401 });
  });
});

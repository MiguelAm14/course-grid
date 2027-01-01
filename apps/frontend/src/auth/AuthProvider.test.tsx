import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@course-grid/shared';
import { apiFetch } from '../lib/api';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './auth-context';

const user: AuthUser = {
  id: 'user-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: null,
  plan: '1',
  isGuest: false,
};

function Probe() {
  const { status, user: current, login, logout } = useAuth();

  return (
    <div>
      <span data-testid="status">{status}</span>
      {current && <span data-testid="email">{current.email}</span>}
      <button type="button" onClick={login}>
        login
      </button>
      <button type="button" onClick={() => void logout()}>
        logout
      </button>
    </div>
  );
}

function fetchMock(status: number, body?: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock(401));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('starts loading and becomes anonymous when there is no session', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(screen.getByTestId('status').textContent).toBe('loading');
    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('anonymous'),
    );
  });

  it('becomes authenticated with the user returned by /auth/me', async () => {
    vi.stubGlobal(
      'fetch',
      fetchMock(200, {
        user,
        expiresAt: '2026-11-20T00:00:00.000Z',
      }),
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('authenticated'),
    );
    expect(screen.getByTestId('email').textContent).toBe('ana@example.com');
  });

  it('logs out and clears the session', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ user, expiresAt: '2026-11-20T00:00:00.000Z' }),
        })
        .mockResolvedValueOnce({ ok: true, status: 204, json: async () => {} }),
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('authenticated'),
    );

    screen.getByText('logout').click();

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('anonymous'),
    );
  });

  it('becomes anonymous when an API call returns 401 during use', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ user, expiresAt: '2026-11-20T00:00:00.000Z' }),
        })
        .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) }),
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('authenticated'),
    );

    await act(async () => {
      await apiFetch('/preferences').catch(() => undefined);
    });

    expect(screen.getByTestId('status').textContent).toBe('anonymous');
    expect(screen.queryByTestId('email')).toBeNull();
  });
});

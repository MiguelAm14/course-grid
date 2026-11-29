import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { HomePage } from './HomePage';

function renderHome(initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function fetchMock(status: number) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({}),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('HomePage', () => {
  it('shows the Google sign-in button without a session', async () => {
    vi.stubGlobal('fetch', fetchMock(401));

    renderHome();

    const link = await screen.findByRole('link', {
      name: 'Iniciar sesión con Google',
    });

    expect(link.getAttribute('href')).toBe(
      'http://localhost:3000/api/auth/google',
    );
  });

  it('shows an error message when the OAuth flow failed', async () => {
    vi.stubGlobal('fetch', fetchMock(401));

    renderHome(['/?auth=oauth_failed']);

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toContain(
      'No pudimos iniciar sesión con Google',
    );
  });

  it('links to the profile when already authenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          user: {
            id: 'user-1',
            email: 'ana@example.com',
            name: 'Ana',
            photoUrl: null,
            preferredShift: 'ANY',
          },
          expiresAt: '2026-11-20T00:00:00.000Z',
        }),
      }),
    );

    renderHome();

    const link = await screen.findByRole('link', {
      name: 'Ir a mi perfil',
    });

    expect(link.getAttribute('href')).toBe('/profile');
    expect(
      screen.getByRole('link', { name: 'Mi avance' }).getAttribute('href'),
    ).toBe('/progress');
    expect(
      screen.getByRole('link', { name: 'Preferencias' }).getAttribute('href'),
    ).toBe('/preferences');
    expect(
      screen.getByRole('link', { name: 'Horarios' }).getAttribute('href'),
    ).toBe('/schedules');
    expect(
      screen.getByRole('link', { name: 'Mis Horarios' }).getAttribute('href'),
    ).toBe('/saved-schedules');
  });
});

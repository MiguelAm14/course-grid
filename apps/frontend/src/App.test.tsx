import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';

function renderApp(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const session = {
  user: {
    id: 'user-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    preferredShift: 'ANY',
  },
  expiresAt: '2026-11-20T00:00:00.000Z',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('App routes', () => {
  it('redirects anonymous visitors from /profile to the landing page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      }),
    );

    renderApp(['/profile']);

    expect(
      await screen.findByRole('link', {
        name: 'Iniciar sesión con Google',
      }),
    ).toBeTruthy();
  });

  it('redirects anonymous visitors from /progress to the landing page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      }),
    );

    renderApp(['/progress']);

    expect(
      await screen.findByRole('link', {
        name: 'Iniciar sesión con Google',
      }),
    ).toBeTruthy();
  });

  it('shows the progress grid for an authenticated visitor', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => session,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          {
            code: 'a',
            name: 'Plan A',
            subjects: 1,
            activeOfferings: 0,
            lastSuccessAt: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          plan: 'a',
          subjects: [
            {
              subjectId: 'subject-1',
              clave: 'MAT101',
              materia: 'Cálculo',
              creditos: 4,
              approved: false,
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/progress']);

    expect(await screen.findByText('Cálculo')).toBeTruthy();
  });

  it('shows the profile for an authenticated visitor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => session,
      }),
    );

    renderApp(['/profile']);

    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('ana@example.com')).toBeTruthy();
  });
});

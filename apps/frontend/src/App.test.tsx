import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/ToastProvider';
import { ThemeProvider } from './theme/ThemeProvider';

function renderApp(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const session = {
  user: {
    id: 'user-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    plan: '1',
    isGuest: false,
  },
  expiresAt: '2026-11-20T00:00:00.000Z',
};

/** Answers each endpoint like the real API for an authenticated student. */
function stubAuthenticatedApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) => {
      const body = url.endsWith('/auth/me')
        ? session
        : url.endsWith('/catalog/plans')
          ? []
          : url.endsWith('/preferences')
            ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
            : url.endsWith('/saved-schedules')
              ? []
              : null;

      return Promise.resolve({
        ok: body !== null,
        status: body !== null ? 200 : 404,
        json: async () => body,
      });
    }),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('App routes', () => {
  it('opens the privacy notice without waiting for the session', () => {
    // The session check never answers, like a server that is still waking up.
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));

    renderApp(['/privacidad']);

    expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Iniciar sesión con Google' })).toBeNull();
  });

  it('opens the privacy notice for a signed-in student too', async () => {
    stubAuthenticatedApi();

    renderApp(['/privacidad']);

    expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
  });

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
    const plans = [
      {
        code: 'a',
        name: 'Plan A',
        subjects: 1,
        activeOfferings: 0,
        lastSuccessAt: null,
      },
    ];
    const progress = {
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
    };
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const body = url.endsWith('/auth/me')
        ? session
        : url.endsWith('/catalog/plans')
          ? plans
          : url.includes('/progress/subjects')
            ? progress
            : url.endsWith('/preferences')
              ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
              : url.endsWith('/saved-schedules')
                ? []
                : null;

      return Promise.resolve({
        ok: body !== null,
        status: body !== null ? 200 : 404,
        json: async () => body,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/progress']);

    expect(await screen.findByText('Cálculo')).toBeTruthy();
  });

  it('redirects anonymous visitors from /preferences to the landing page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      }),
    );

    renderApp(['/preferences']);

    expect(
      await screen.findByRole('link', {
        name: 'Iniciar sesión con Google',
      }),
    ).toBeTruthy();
  });

  it('shows the preferences page for an authenticated visitor', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => session,
        });
      }

      if (url.endsWith('/catalog/plans')) {
        return Promise.resolve({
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
        });
      }

      if (url.includes('/catalog/subjects')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            plan: 'a',
            query: '',
            subjects: [
              {
                subjectId: 'subject-1',
                clave: 'MAT101',
                materia: 'Cálculo',
                creditos: 4,
                profesores: [{ professorId: 'professor-1', nombre: 'Ana' }],
              },
            ],
          }),
        });
      }

      if (url.endsWith('/preferences')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            selectedSubjects: [
              {
                subjectId: 'subject-1',
                clave: 'MAT101',
                materia: 'Cálculo',
                creditos: 4,
              },
            ],
            exclusions: [],
            hours: { desde: null, hasta: null },
          }),
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/preferences']);

    expect(
      await screen.findByRole('heading', { name: '¿Qué vas a llevar?' }),
    ).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Quitar Cálculo' }),
    ).toBeTruthy();
  });

  it('redirects anonymous visitors from /schedules to the landing page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      }),
    );

    renderApp(['/schedules']);

    expect(
      await screen.findByRole('link', {
        name: 'Iniciar sesión con Google',
      }),
    ).toBeTruthy();
  });

  it('shows the schedules page for an authenticated visitor', async () => {
    stubAuthenticatedApi();

    renderApp(['/schedules']);

    expect(
      await screen.findByRole('heading', { name: 'Primero elige tus materias' }),
    ).toBeTruthy();
  });

  it('redirects anonymous visitors from /saved-schedules to the landing page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      }),
    );

    renderApp(['/saved-schedules']);

    expect(
      await screen.findByRole('link', {
        name: 'Iniciar sesión con Google',
      }),
    ).toBeTruthy();
  });

  it('shows the saved schedules page for an authenticated visitor', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => session,
        });
      }

      if (url.endsWith('/api/saved-schedules')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [],
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/saved-schedules']);

    expect(
      await screen.findByRole('heading', { name: '0 horarios guardados' }),
    ).toBeTruthy();
    expect(
      await screen.findByText('Aún no tienes horarios guardados.'),
    ).toBeTruthy();
  });

  it('reaches every tab and activates it using only the keyboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        const body = url.endsWith('/auth/me')
          ? session
          : url.endsWith('/catalog/plans')
            ? []
            : url.includes('/progress/subjects')
              ? { plan: '1', subjects: [] }
              : url.endsWith('/preferences')
                ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
                : url.endsWith('/saved-schedules')
                  ? []
                  : null;

        return Promise.resolve({
          ok: body !== null,
          status: body !== null ? 200 : 404,
          json: async () => body,
        });
      }),
    );
    const user = userEvent.setup();

    renderApp(['/']);
    await screen.findByRole('heading', { name: 'Tu próximo semestre' });

    const focusedName = () => {
      const element = document.activeElement as HTMLElement | null;
      return element?.getAttribute('aria-label') ?? element?.textContent ?? '';
    };

    // Skip link first, so the student can jump past the navigation.
    await user.tab();
    expect(focusedName()).toBe('Saltar al contenido');

    for (const tab of [/^Mi avance/, /^Materias/, /^Horarios/, /^Guardados/]) {
      for (let presses = 0; presses < 12 && !tab.test(focusedName().trim()); presses += 1) {
        await user.tab();
      }

      expect(focusedName().trim()).toMatch(tab);
      await user.keyboard('{Enter}');

      const active = screen.getAllByRole('link', { current: 'page' });
      expect(active.map((link) => link.textContent?.trim())).toEqual([focusedName().trim()]);
    }
  });

  it('sends the old /profile address, where sign-in used to land, to Inicio', async () => {
    stubAuthenticatedApi();

    renderApp(['/profile']);

    expect(await screen.findByRole('heading', { name: 'Tu próximo semestre' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();
  });

});

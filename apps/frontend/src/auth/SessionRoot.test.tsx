import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ToastProvider';
import { ThemeProvider } from '../theme/ThemeProvider';
import { AuthProvider } from './AuthProvider';
import { SessionRoot } from './SessionRoot';

const session = {
  user: { id: 'u1', email: 'ana@example.com', name: 'Ana', photoUrl: null, plan: '1', isGuest: false },
  expiresAt: '2027-01-01T00:00:00.000Z',
};

function stubApi(authenticated: boolean, plan: string | null = '1') {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const path = url.replace(/^.*\/api/, '');
      const body = path === '/auth/me'
        ? authenticated ? { ...session, user: { ...session.user, plan } } : null
        : path === '/catalog/plans' ? []
        : path === '/preferences' ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
        : path === '/saved-schedules' ? [] : {};
      return Promise.resolve({ ok: body !== null, status: body !== null ? 200 : 401, json: async () => body });
    }),
  );
}

/** The loading region; the toast region is also a `status`. */
function loadingStatus(): HTMLElement {
  return screen.getByText('Cargando…').closest('[role="status"]') as HTMLElement;
}

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function renderRoot(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <AuthProvider>
         <ToastProvider>
          <Routes>
            <Route path="/" element={<SessionRoot />}>
              <Route index element={<p>Pantalla Inicio</p>} />
              <Route path="schedules" element={<p>Pantalla Horarios</p>} />
            </Route>
          </Routes>
          <Where />
         </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe('SessionRoot', () => {
  it('shows a loading message while the session is checked', () => {
    stubApi(true);
    renderRoot('/');

    expect(screen.getByText('Cargando…')).toBeTruthy();
  });

  it('builds a decorative week while waiting, outside what is announced', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const { container } = renderRoot('/');

    const week = container.querySelector('.cg-loading-week');
    expect(week?.getAttribute('aria-hidden')).toBe('true');
    expect(week?.querySelectorAll('.cg-loading-week__cell')).toHaveLength(30);
    expect(week?.querySelectorAll('.cg-loading-week__cell.is-filled')).toHaveLength(21);
    expect(loadingStatus().textContent).toBe('Cargando…');
  });

  describe('while the server wakes up', () => {
    const hint = 'Estamos encendiendo el servidor; puede tardar hasta un minuto.';

    afterEach(() => {
      vi.useRealTimers();
    });

    it('adds a wake-up hint after a few seconds of waiting', () => {
      vi.useFakeTimers();
      vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
      renderRoot('/');

      expect(screen.getByText('Cargando…')).toBeTruthy();
      expect(screen.queryByText(hint)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(4_999);
      });
      expect(screen.queryByText(hint)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByText(hint)).toBeTruthy();
      expect(loadingStatus().textContent).toContain(hint);
    });

    it('never shows the hint when the session answers in time', async () => {
      stubApi(false);
      renderRoot('/');

      expect(await screen.findByRole('link', { name: 'Iniciar sesión con Google' })).toBeTruthy();
      vi.useFakeTimers();
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      expect(screen.queryByText(hint)).toBeNull();
    });
  });

  it('shows the sign-in, without bars or tabs, to a visitor on /', async () => {
    stubApi(false);
    renderRoot('/');

    expect(await screen.findByRole('link', { name: 'Iniciar sesión con Google' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
  });

  it('sends a visitor from a protected path to / and remembers the path', async () => {
    stubApi(false);
    renderRoot('/schedules?saved=h1');

    expect(await screen.findByRole('link', { name: 'Iniciar sesión con Google' })).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('/');
    expect(window.sessionStorage.getItem('cg-return-to')).toBe('/schedules?saved=h1');
  });

  it('returns a signed-in student to the remembered path once', async () => {
    stubApi(true);
    window.sessionStorage.setItem('cg-return-to', '/schedules');
    renderRoot('/');

    expect(await screen.findByText('Pantalla Horarios')).toBeTruthy();
    expect(window.sessionStorage.getItem('cg-return-to')).toBeNull();
  });

  it('ignores a remembered path that is not internal', async () => {
    stubApi(true);
    window.sessionStorage.setItem('cg-return-to', '//evil.example');
    renderRoot('/');

    expect(await screen.findByText('Pantalla Inicio')).toBeTruthy();
    await waitFor(() => expect(window.sessionStorage.getItem('cg-return-to')).toBeNull());
  });

  it('shows the layout with tabs to a signed-in student', async () => {
    stubApi(true);
    renderRoot('/');

    expect(await screen.findByRole('navigation', { name: 'Principal' })).toBeTruthy();
    expect(screen.getByText('Pantalla Inicio')).toBeTruthy();
  });

  it('asks a student without a career to pick one before any tab', async () => {
    stubApi(true, null);
    const fetchMock = vi.mocked(fetch);
    renderRoot('/');

    expect(await screen.findByRole('heading', { name: '¿Qué carrera estudias?' })).toBeTruthy();
    expect(screen.queryByText('Pantalla Inicio')).toBeNull();

    // The tabs are there but switched off, and the account menu still works.
    const tabs = screen.getByRole('navigation', { name: 'Principal' });
    expect(tabs.querySelectorAll('a')).toHaveLength(0);
    expect(tabs.querySelectorAll('[aria-disabled="true"]')).toHaveLength(4);
    expect(screen.getByRole('button', { name: /Cuenta de Ana/ })).toBeTruthy();

    // No student data is requested before the career is known.
    const paths = fetchMock.mock.calls.map(([url]) => String(url).replace(/^.*\/api/, ''));
    expect(paths).not.toContain('/preferences');
    expect(paths).not.toContain('/saved-schedules');
  });

  it('tells the student their guest data was merged, then clears the parameter', async () => {
    stubApi(true);
    renderRoot('/?auth=merged');

    expect(
      await screen.findByText('Agregamos lo que hiciste como invitado a tu cuenta.'),
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/'));
  });

  it('shows no merge notice without the parameter', async () => {
    stubApi(true);
    renderRoot('/');

    await screen.findByText('Pantalla Inicio');
    expect(screen.queryByText(/como invitado a tu cuenta/)).toBeNull();
  });
});

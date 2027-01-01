import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { ThemeProvider } from '../theme/ThemeProvider';
import { AppLayout } from './AppLayout';

const session = {
  user: { id: 'u1', email: 'ana@example.com', name: 'Ana', photoUrl: null, plan: '1', isGuest: false },
  expiresAt: '2027-01-01T00:00:00.000Z',
};

function stubApi(selected: number, saved: number, guest = false) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const path = url.replace(/^.*\/api/, '');
      calls.push(`${init?.method ?? 'GET'} ${path}`);
      const body = path === '/auth/me'
        ? guest
          ? { ...session, user: { ...session.user, email: null, name: null, isGuest: true } }
          : session
        : path === '/catalog/plans'
          ? []
          : path === '/preferences'
            ? {
                selectedSubjects: Array.from({ length: selected }, (_, i) => ({
                  subjectId: `s${i}`, clave: `C${i}`, materia: `M${i}`, creditos: 4,
                })),
                exclusions: [],
                hours: { desde: null, hasta: null },
              }
            : path === '/saved-schedules'
              ? Array.from({ length: saved }, (_, i) => ({
                  id: `h${i}`, name: `H${i}`, createdAt: '2026-12-01T00:00:00Z', sections: [],
                }))
              : {};
      return Promise.resolve({ ok: true, status: path === '/auth/logout' ? 204 : 200, json: async () => body });
    }),
  );
  return calls;
}

function renderLayout(url = '/progress') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <AuthProvider>
          <StudentDataProvider plan="1">
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<p>Pantalla Inicio</p>} />
                <Route path="/progress" element={<p>Pantalla Avance</p>} />
                <Route path="/preferences" element={<p>Pantalla Materias</p>} />
              </Route>
            </Routes>
          </StudentDataProvider>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('AppLayout', () => {
  it('shows the logo, theme toggle, account and the four tabs in flow order', async () => {
    stubApi(0, 0);
    renderLayout();

    expect(screen.getByRole('link', { name: 'Course Grid, ir a Inicio' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('button', { name: /Cambiar a modo/ })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Cuenta de Ana' })).toBeTruthy();

    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Mi avance',
      'Materias',
      'Horarios',
      'Guardados',
    ]);
  });

  it('marks the current tab and changes screen without reloading', () => {
    stubApi(0, 0);
    renderLayout('/progress');

    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Mi avance' }).getAttribute('aria-current')).toBe('page');

    fireEvent.click(within(nav).getByRole('link', { name: 'Materias' }));

    expect(screen.getByText('Pantalla Materias')).toBeTruthy();
    expect(within(nav).getByRole('link', { name: /Materias/ }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Mi avance' }).getAttribute('aria-current')).toBeNull();
  });

  it('shows the counters of selected subjects and saved schedules, hiding zeros', async () => {
    stubApi(3, 2);
    renderLayout();

    expect(await screen.findByRole('link', { name: /^Materias\s*\(3\)$/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Guardados\s*\(2\)$/ })).toBeTruthy();
  });

  it('does not show a counter at zero', async () => {
    stubApi(0, 0);
    renderLayout();
    await screen.findByRole('button', { name: 'Cuenta de Ana' });

    expect(screen.getByRole('link', { name: 'Materias' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Guardados' })).toBeTruthy();
  });

  it('toggles the theme and remembers it', async () => {
    stubApi(0, 0);
    document.documentElement.dataset.theme = 'light';
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo oscuro' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('cg-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'Cambiar a modo claro' })).toBeTruthy();
  });

  it('opens the account menu with the name and logout, and closes it with Escape', async () => {
    const calls = stubApi(0, 0);
    renderLayout();

    const trigger = await screen.findByRole('button', { name: 'Cuenta de Ana' });
    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('ana@example.com')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('ana@example.com')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(calls).toContain('POST /auth/logout');
  });

  it('offers a skip link to the content', () => {
    stubApi(0, 0);
    renderLayout();

    expect(screen.getByRole('link', { name: 'Saltar al contenido' }).getAttribute('href')).toBe('#contenido');
    expect(screen.getByRole('main').id).toBe('contenido');
  });

  describe('guest notice', () => {
    const notice = 'Estás usando Course Grid como invitado.';

    it('is shown to a guest, and stays closed across tabs once closed', async () => {
      stubApi(0, 0, true);
      renderLayout('/progress');

      expect(await screen.findByText(notice)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
      expect(screen.queryByText(notice)).toBeNull();

      const nav = screen.getByRole('navigation', { name: 'Principal' });
      fireEvent.click(within(nav).getByRole('link', { name: 'Materias' }));
      expect(screen.getByText('Pantalla Materias')).toBeTruthy();
      expect(screen.queryByText(notice)).toBeNull();
    });

    it('comes back on the next visit', async () => {
      stubApi(0, 0, true);
      const first = renderLayout('/progress');
      await screen.findByText(notice);
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
      first.unmount();

      renderLayout('/progress');
      expect(await screen.findByText(notice)).toBeTruthy();
    });

    it('is not shown to a Google account', async () => {
      stubApi(0, 0, false);
      renderLayout('/progress');
      await screen.findByRole('button', { name: 'Cuenta de Ana' });

      expect(screen.queryByText(notice)).toBeNull();
    });
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { ApiError } from '../lib/api';
import { TEASER_INTERVAL_MS } from '../components/OptionsTeaser';
import { ThemeProvider } from '../theme/ThemeProvider';
import { LoginPage } from './LoginPage';

const startGuest = vi.fn();

function renderLogin(url = '/') {
  const auth = {
    status: 'anonymous',
    user: null,
    login: vi.fn(),
    logout: vi.fn(),
    startGuest,
    leaveGuest: vi.fn(),
    setUserPlan: vi.fn(),
  } as AuthContextValue;

  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthContext.Provider value={auth}>
        <ThemeProvider>
          <LoginPage />
        </ThemeProvider>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.useRealTimers();
  startGuest.mockReset();
});

describe('LoginPage', () => {
  it('links to the Google sign-in', () => {
    renderLogin();

    expect(
      screen.getByRole('link', { name: 'Iniciar sesión con Google' }).getAttribute('href'),
    ).toBe('http://localhost:3000/api/auth/google');
  });

  it('links to the privacy notice', () => {
    renderLogin();

    expect(
      screen.getByRole('link', { name: 'Aviso de privacidad' }).getAttribute('href'),
    ).toBe('/privacidad');
  });

  it('says what the app does and lets the student switch theme', () => {
    renderLogin();

    expect(screen.getByRole('heading', { level: 1, name: 'Arma tu horario como tú lo quieres.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /modo (oscuro|claro)/ })).toBeTruthy();
  });

  it('cycles through example options like the strip in Horarios', () => {
    vi.useFakeTimers();
    renderLogin();

    expect(screen.getByText('Opción 1 de 12')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(TEASER_INTERVAL_MS);
    });
    expect(screen.getByText('Opción 2 de 12')).toBeTruthy();
  });

  it('explains a failed OAuth flow', () => {
    renderLogin('/?auth=oauth_failed');

    expect(screen.getByRole('alert').textContent).toContain(
      'No pudimos iniciar sesión con Google',
    );
  });

  describe('guest mode', () => {
    it('offers «Continuar como invitado» below the Google button, with no warning', () => {
      const { container } = renderLogin();

      const google = screen.getByRole('link', { name: 'Iniciar sesión con Google' });
      const guest = screen.getByRole('button', { name: 'Continuar como invitado' });
      expect(guest.classList.contains('cg-button--secondary')).toBe(true);
      expect(google.compareDocumentPosition(guest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(container.textContent).not.toMatch(/15 días|perder|navegador/i);
    });

    it('starts the guest session and stays disabled while it waits', async () => {
      let finish = () => {};
      startGuest.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
      renderLogin();

      fireEvent.click(screen.getByRole('button', { name: 'Continuar como invitado' }));

      expect(startGuest).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(
          (screen.getByRole('button', { name: 'Continuar como invitado' }) as HTMLButtonElement).disabled,
        ).toBe(true),
      );
      finish();
    });

    it('shows the limit alert on a 429', async () => {
      startGuest.mockRejectedValue(new ApiError(429, 'limit'));
      renderLogin();

      fireEvent.click(screen.getByRole('button', { name: 'Continuar como invitado' }));

      expect((await screen.findByRole('alert')).textContent).toContain(
        'Se crearon muchas cuentas de invitado desde esta red. Espera unos minutos o entra con Google.',
      );
      expect(
        (screen.getByRole('button', { name: 'Continuar como invitado' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    it('shows a general alert on any other failure', async () => {
      startGuest.mockRejectedValue(new ApiError(500, 'boom'));
      renderLogin();

      fireEvent.click(screen.getByRole('button', { name: 'Continuar como invitado' }));

      expect((await screen.findByRole('alert')).textContent).toContain(
        'No pudimos entrar como invitado',
      );
    });
  });
});

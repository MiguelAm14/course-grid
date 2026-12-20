import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEASER_INTERVAL_MS } from '../components/OptionsTeaser';
import { ThemeProvider } from '../theme/ThemeProvider';
import { LoginPage } from './LoginPage';

function renderLogin(url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

afterEach(() => vi.useRealTimers());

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
});

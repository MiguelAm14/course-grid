import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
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

describe('LoginPage', () => {
  it('links to the Google sign-in', () => {
    renderLogin();

    expect(
      screen.getByRole('link', { name: 'Iniciar sesión con Google' }).getAttribute('href'),
    ).toBe('http://localhost:3000/api/auth/google');
  });

  it('says what the app does and lets the student switch theme', () => {
    renderLogin();

    expect(screen.getByRole('heading', { level: 1, name: 'Arma tu horario como tú lo quieres.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /modo (oscuro|claro)/ })).toBeTruthy();
  });

  it('explains a failed OAuth flow', () => {
    renderLogin('/?auth=oauth_failed');

    expect(screen.getByRole('alert').textContent).toContain(
      'No pudimos iniciar sesión con Google',
    );
  });
});

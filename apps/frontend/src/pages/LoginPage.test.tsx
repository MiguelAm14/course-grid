import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LoginPage } from './LoginPage';

function renderLogin(url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <LoginPage />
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

  it('explains a failed OAuth flow', () => {
    renderLogin('/?auth=oauth_failed');

    expect(screen.getByRole('alert').textContent).toContain(
      'No pudimos iniciar sesión con Google',
    );
  });
});

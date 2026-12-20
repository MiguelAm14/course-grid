import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../theme/ThemeProvider';
import { PrivacyPage } from './PrivacyPage';

function renderPrivacy() {
  return render(
    <MemoryRouter initialEntries={['/privacidad']}>
      <ThemeProvider>
        <PrivacyPage />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('PrivacyPage', () => {
  it('says the app is not an official service of the school', () => {
    renderPrivacy();

    expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeTruthy();
    expect(
      screen.getByText(/no es un servicio oficial del Instituto Tecnológico de La Laguna/),
    ).toBeTruthy();
  });

  it('covers what is stored, why, where, cookies and how to delete it', () => {
    renderPrivacy();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'Qué guardamos',
      'Para qué lo usamos',
      'Dónde se guarda',
      'Cookies',
      'La oferta de materias',
      'Borrar tus datos',
    ]);
  });

  it('tells the student how to ask for their data to be deleted', () => {
    renderPrivacy();

    expect(
      screen.getByRole('link', { name: 'mayent.dev@gmail.com' }).getAttribute('href'),
    ).toBe('mailto:mayent.dev@gmail.com');
    expect(screen.getByText(/en un plazo de 7 días/)).toBeTruthy();
  });

  it('does not name the hosting providers', () => {
    const { container } = renderPrivacy();

    expect(container.textContent).not.toMatch(/Render|Neon/);
  });

  it('links back to the app and lets the student switch theme', () => {
    renderPrivacy();

    expect(
      screen.getByRole('link', { name: 'Volver a Course Grid' }).getAttribute('href'),
    ).toBe('/');
    expect(screen.getByRole('button', { name: /modo (oscuro|claro)/ })).toBeTruthy();
  });
});

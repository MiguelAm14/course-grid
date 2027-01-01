import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { StudentDataContext } from '../data/student-data-context';
import type { StudentDataValue } from '../data/student-data-context';
import { ThemeProvider } from '../theme/ThemeProvider';
import { ToastProvider } from './ToastProvider';
import { TopBar } from './TopBar';

const logout = vi.fn();

const plan = { code: '1', name: 'INGENIERIA EN SISTEMAS COMPUTACIONALES', subjects: 60, activeOfferings: 142, lastSuccessAt: null };

function renderBar(options: { withData: boolean; userPlan: string | null }) {
  const auth = {
    status: 'authenticated',
    user: { id: 'u', email: 'ana@example.com', name: 'Ana Torres', plan: options.userPlan },
    login: vi.fn(),
    logout,
    setUserPlan: vi.fn(),
  } as unknown as AuthContextValue;
  const data = { plan, plans: [plan] } as unknown as StudentDataValue;

  const bar = (
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <ThemeProvider>
          <ToastProvider>
            <TopBar />
          </ToastProvider>
        </ThemeProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  );

  return render(
    options.withData ? (
      <StudentDataContext.Provider value={data}>{bar}</StudentDataContext.Provider>
    ) : (
      bar
    ),
  );
}

afterEach(() => {
  logout.mockReset();
  vi.unstubAllGlobals();
});

describe('TopBar account menu', () => {
  it('shows the career and opens the change dialog', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderBar({ withData: true, userPlan: '1' });

    fireEvent.click(screen.getByRole('button', { name: /Cuenta de Ana Torres/ }));
    expect(screen.getByText('Carrera')).toBeTruthy();
    expect(screen.getByText('Ingeniería en Sistemas Computacionales')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar carrera' }));
    expect(screen.getByRole('dialog', { name: 'Cambiar carrera' })).toBeTruthy();
  });

  it('keeps «Cerrar sesión» working', () => {
    renderBar({ withData: true, userPlan: '1' });

    fireEvent.click(screen.getByRole('button', { name: /Cuenta de Ana Torres/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(logout).toHaveBeenCalled();
  });

  it('has no career section before a career is picked', () => {
    renderBar({ withData: false, userPlan: null });

    fireEvent.click(screen.getByRole('button', { name: /Cuenta de Ana Torres/ }));
    expect(screen.queryByText('Carrera')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cambiar carrera' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy();
  });
});

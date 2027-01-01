import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { LeaveGuestDialog } from './LeaveGuestDialog';

const leaveGuest = vi.fn();

function stubWide(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: wide, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
}

function renderDialog(onClose = vi.fn()) {
  const auth = {
    status: 'authenticated',
    user: null,
    login: vi.fn(),
    logout: vi.fn(),
    startGuest: vi.fn(),
    leaveGuest,
    setUserPlan: vi.fn(),
  } as AuthContextValue;

  render(
    <AuthContext.Provider value={auth}>
      <LeaveGuestDialog onClose={onClose} />
    </AuthContext.Provider>,
  );
  return onClose;
}

afterEach(() => {
  leaveGuest.mockReset();
  vi.unstubAllGlobals();
});

describe('LeaveGuestDialog', () => {
  it('says what leaving deletes and offers Google', () => {
    stubWide(true);
    renderDialog();

    expect(screen.getByRole('dialog', { name: '¿Salir del modo invitado?' })).toBeTruthy();
    expect(
      screen.getByText(
        'Si sales, se borra lo que hiciste como invitado: tu avance, tus materias y tu horario guardado. Para conservarlo, entra con Google.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Entrar con Google' }).getAttribute('href'),
    ).toBe('http://localhost:3000/api/auth/google');
  });

  it('closes with Cancelar, the close button and Escape, without calling the API', () => {
    stubWide(true);
    const onClose = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(3);
    expect(leaveGuest).not.toHaveBeenCalled();
  });

  it('deletes and leaves with «Borrar y salir»', async () => {
    stubWide(true);
    leaveGuest.mockResolvedValue(undefined);
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar y salir' }));

    await waitFor(() => expect(leaveGuest).toHaveBeenCalledTimes(1));
  });

  it('stays open with an alert when leaving fails', async () => {
    stubWide(true);
    leaveGuest.mockRejectedValue(new Error('down'));
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar y salir' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'No pudimos salir del modo invitado',
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Borrar y salir' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('is a centred window from 640 px', () => {
    stubWide(true);
    renderDialog();
    expect(document.querySelector('.cg-sheet-dialog--modal')).toBeTruthy();
  });

  it('is a bottom sheet on a phone', () => {
    stubWide(false);
    renderDialog();
    expect(document.querySelector('.cg-sheet-dialog--modal')).toBeNull();
    expect(document.querySelector('.cg-sheet-dialog')).toBeTruthy();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { ChangePlanDialog } from './ChangePlanDialog';
import { ToastProvider } from './ToastProvider';

const plans = [
  { code: '3', name: 'INGENIERIA ELECTRICA', subjects: 10, activeOfferings: 108, lastSuccessAt: null },
  { code: '2', name: 'INGENIERIA INDUSTRIAL', subjects: 10, activeOfferings: 243, lastSuccessAt: null },
  { code: '1', name: 'INGENIERIA EN SISTEMAS COMPUTACIONALES', subjects: 60, activeOfferings: 142, lastSuccessAt: null },
];

const setUserPlan = vi.fn();
const onClose = vi.fn();

function stubFetch(fail = false) {
  const calls: Array<{ method: string; body: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method: init?.method ?? 'GET', body });
      return Promise.resolve({
        ok: !fail,
        status: fail ? 500 : 200,
        json: async () => ({ plan: (body as { plan: string } | undefined)?.plan }),
      });
    }),
  );
  return calls;
}

function stubMedia(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: wide,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderDialog() {
  const value = { status: 'authenticated', user: null, login: vi.fn(), logout: vi.fn(), startGuest: vi.fn(), leaveGuest: vi.fn(), setUserPlan } as AuthContextValue;
  return render(
    <AuthContext.Provider value={value}>
      <ToastProvider>
        <ChangePlanDialog plans={plans} currentCode="1" onClose={onClose} />
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => stubMedia(true));

afterEach(() => {
  vi.unstubAllGlobals();
  setUserPlan.mockReset();
  onClose.mockReset();
});

describe('ChangePlanDialog', () => {
  it('marks the current career and keeps the button off until another is picked', () => {
    stubFetch();
    renderDialog();

    expect(screen.getByText('Actual')).toBeTruthy();
    expect((screen.getByRole('radio', { name: /Sistemas Computacionales/ }) as HTMLInputElement).checked).toBe(true);
    const button = screen.getByRole('button', { name: 'Cambiar a Sistemas' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: /Industrial/ }));
    expect((screen.getByRole('button', { name: 'Cambiar a Industrial' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('saves the career, closes and offers to undo', async () => {
    const calls = stubFetch();
    renderDialog();

    fireEvent.click(screen.getByRole('radio', { name: /Industrial/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar a Industrial' }));

    await waitFor(() => expect(setUserPlan).toHaveBeenCalledWith('2'));
    expect(calls[0]).toEqual({ method: 'PUT', body: { plan: '2' } });
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText('Ahora ves Ingeniería Industrial.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(setUserPlan).toHaveBeenLastCalledWith('1'));
    expect(calls[1]).toEqual({ method: 'PUT', body: { plan: '1' } });
  });

  it('keeps the dialog open and says so when saving fails', async () => {
    stubFetch(true);
    renderDialog();

    fireEvent.click(screen.getByRole('radio', { name: /Industrial/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar a Industrial' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(setUserPlan).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with Cancelar and with Escape without changing anything', () => {
    const calls = stubFetch();
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(calls).toHaveLength(0);
    expect(setUserPlan).not.toHaveBeenCalled();
  });

  it('is a modal window on wide screens and a bottom sheet on a phone', () => {
    stubFetch();
    const { container, unmount } = renderDialog();
    expect(container.ownerDocument.querySelector('.cg-sheet-dialog--modal')).toBeTruthy();
    unmount();

    stubMedia(false);
    renderDialog();
    expect(document.querySelector('.cg-sheet-dialog')).toBeTruthy();
    expect(document.querySelector('.cg-sheet-dialog--modal')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy();
  });
});

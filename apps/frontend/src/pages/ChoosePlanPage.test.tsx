import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { ChoosePlanPage } from './ChoosePlanPage';

const plans = [
  { code: '3', name: 'INGENIERIA ELECTRICA', subjects: 10, activeOfferings: 108, lastSuccessAt: null },
  { code: '5', name: 'INGENIERIA QUIMICA', subjects: 0, activeOfferings: 0, lastSuccessAt: null },
  { code: '1', name: 'INGENIERIA EN SISTEMAS COMPUTACIONALES', subjects: 60, activeOfferings: 1, lastSuccessAt: null },
];

const setUserPlan = vi.fn();

function stubApi(options: { plans?: unknown; failSave?: boolean; failPlans?: boolean } = {}) {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const path = url.replace(/^.*\/api/, '');
      const method = init?.method ?? 'GET';
      calls.push({ method, path, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });

      if (path === '/catalog/plans') {
        return options.failPlans
          ? Promise.resolve({ ok: false, status: 500, json: async () => ({}) })
          : Promise.resolve({ ok: true, status: 200, json: async () => options.plans ?? plans });
      }

      return options.failSave
        ? Promise.resolve({ ok: false, status: 500, json: async () => ({}) })
        : Promise.resolve({ ok: true, status: 200, json: async () => ({ plan: '3' }) });
    }),
  );

  return calls;
}

function renderPage() {
  const value = { status: 'authenticated', user: null, login: vi.fn(), logout: vi.fn(), startGuest: vi.fn(), leaveGuest: vi.fn(), setUserPlan } as AuthContextValue;
  return render(
    <AuthContext.Provider value={value}>
      <ChoosePlanPage />
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUserPlan.mockReset();
});

describe('ChoosePlanPage', () => {
  it('lists the careers in the order received, with their key and groups', async () => {
    stubApi();
    renderPage();

    expect(await screen.findByRole('heading', { name: '¿Qué carrera estudias?' })).toBeTruthy();
    const options = await screen.findAllByRole('radio');

    expect(options).toHaveLength(3);
    expect(screen.getAllByRole('radio').map((radio) => (radio as HTMLInputElement).value)).toEqual(['3', '5', '1']);
    expect(screen.getByText('Ingeniería Eléctrica')).toBeTruthy();
    expect(screen.getByText('Clave 3 · 108 grupos')).toBeTruthy();
    expect(screen.getByText('Clave 5 · Sin grupos aún')).toBeTruthy();
    expect(screen.getByText('Clave 1 · 1 grupo')).toBeTruthy();
  });

  it('keeps «Continuar» disabled until a career is picked', async () => {
    stubApi();
    renderPage();
    await screen.findAllByRole('radio');

    const button = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: /Ingeniería Eléctrica/ }));

    expect(button.disabled).toBe(false);
    expect(screen.getByText('Elegiste Ingeniería Eléctrica.')).toBeTruthy();
  });

  it('saves the pick in the account and tells the session', async () => {
    const calls = stubApi();
    renderPage();
    await screen.findAllByRole('radio');

    fireEvent.click(screen.getByRole('radio', { name: /Ingeniería Eléctrica/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() => expect(setUserPlan).toHaveBeenCalledWith('3'));
    expect(calls.find((call) => call.method === 'PUT')).toMatchObject({
      path: '/account/plan',
      body: { plan: '3' },
    });
  });

  it('accepts a career without groups', async () => {
    stubApi();
    renderPage();
    await screen.findAllByRole('radio');

    fireEvent.click(screen.getByRole('radio', { name: /Ingeniería Química/ }));

    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says so and lets the student retry when the save fails', async () => {
    stubApi({ failSave: true });
    renderPage();
    await screen.findAllByRole('radio');

    fireEvent.click(screen.getByRole('radio', { name: /Ingeniería Eléctrica/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos guardar tu carrera');
    expect(setUserPlan).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('explains when no career is known yet', async () => {
    stubApi({ plans: [] });
    renderPage();

    expect(await screen.findByText(/La oferta de las carreras aún no se ha cargado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
  });

  it('shows a loading line while the careers arrive and an error if they fail', async () => {
    stubApi({ failPlans: true });
    renderPage();

    expect(screen.getByText('Cargando carreras…')).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos cargar las carreras');
  });
});

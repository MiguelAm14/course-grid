import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ToastProvider';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { SavedSchedulesPage } from './SavedSchedulesPage';

const section = (id: string, active = true) => ({
  offeringId: `o-${id}`,
  subjectId: `s-${id}`,
  clave: `MAT10${id}`,
  materia: id === '1' ? 'Cálculo' : 'Probabilidad y Estadística',
  seccion: id === '1' ? 'A' : '4',
  profesor: 'Ana',
  isActive: active,
  horarios: [{ dia: 'Lunes', horaInicio: '07:00', horaFin: '09:00', salon: 'A1' }],
});

const schedules = [
  { id: 'h1', name: 'Mañanas', createdAt: '2026-12-16T12:00:00Z', sections: [section('1')] },
  { id: 'h2', name: 'Sin huecos', createdAt: '2026-12-15T12:00:00Z', sections: [section('2', false)] },
];

function stubApi(options: { saved?: typeof schedules; failing?: Set<string> } = {}) {
  const calls: Array<{ method: string; path: string; body: unknown; keepalive?: boolean }> = [];

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const path = url.replace(/^.*\/api/, '');
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method, path, body, keepalive: init?.keepalive });

      if (options.failing?.has(method)) {
        return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
      }

      if (method === 'DELETE') {
        return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
      }

      const payload =
        method === 'PATCH'
          ? { ...schedules[0], name: body.name }
          : path === '/catalog/plans'
            ? [{ code: '1', name: 'Plan', subjects: 1, activeOfferings: 1, lastSuccessAt: null }]
            : path.startsWith('/progress/subjects')
              ? { plan: '1', subjects: [] }
              : path === '/preferences'
                ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
                : (options.saved ?? schedules);

      return Promise.resolve({ ok: true, status: 200, json: async () => payload });
    }),
  );

  return calls;
}

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/saved-schedules']}>
      <ToastProvider>
        <StudentDataProvider plan="1">
          <SavedSchedulesPage />
          <Where />
        </StudentDataProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('SavedSchedulesPage', () => {
  it('says what it is loading while the schedules arrive', async () => {
    stubApi();
    renderPage();

    expect(screen.getByText('Cargando tus horarios guardados…').getAttribute('role')).toBe('status');
    expect(await screen.findByRole('heading', { level: 1, name: '2 horarios guardados' })).toBeTruthy();
  });

  it('counts the saved schedules and shows the key facts of each card', async () => {
    stubApi();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: '2 horarios guardados' })).toBeTruthy();
    const card = screen.getByRole('heading', { name: 'Mañanas' }).closest('article') as HTMLElement;

    expect(within(card).getByText('Entras 7:00, sales 9:00, sin huecos')).toBeTruthy();
    expect(within(card).getByText(/Guardado el 16 de diciembre/)).toBeTruthy();
    expect(within(card).getByRole('img', { name: /Calendario/ })).toBeTruthy();
  });

  it('warns about a group that is no longer offered and offers another option', async () => {
    stubApi();
    renderPage();

    const card = (await screen.findByRole('heading', { name: 'Sin huecos' })).closest('article') as HTMLElement;
    expect(within(card).getByText('El grupo 4 de Probabilidad y Estadística ya no está en la oferta.')).toBeTruthy();

    fireEvent.click(within(card).getByRole('button', { name: 'Buscar otra opción' }));
    expect(screen.getByTestId('where').textContent).toBe('/schedules');

    const clean = screen.getByRole('heading', { name: 'Mañanas' }).closest('article') as HTMLElement;
    expect(within(clean).queryByRole('button', { name: 'Buscar otra opción' })).toBeNull();
  });

  it('marks a schedule with an overlap and says who loses time', async () => {
    const overlapping = [
      {
        ...schedules[0],
        sections: [section('1'), section('2')],
        overlaps: [
          {
            subjectId: 's-1',
            materia: 'Cálculo',
            otherSubjectId: 's-2',
            dia: 'Lunes',
            horaInicio: '08:00',
            horaFin: '09:00',
            minutos: 60,
          },
        ],
      },
    ] as unknown as typeof schedules;
    stubApi({ saved: overlapping });
    renderPage();

    const card = (await screen.findByRole('heading', { name: 'Mañanas' })).closest('article') as HTMLElement;
    expect(within(card).getByText('Con empalme')).toBeTruthy();
    expect(within(card).getByRole('listitem').textContent).toBe(
      'Lunes de 8:00 a 9:00: Cálculo pierde 1 h por Probabilidad y Estadística.',
    );
  });

  it('opens the schedule in Horarios', async () => {
    stubApi();
    renderPage();

    const card = (await screen.findByRole('heading', { name: 'Mañanas' })).closest('article') as HTMLElement;
    expect(within(card).getByRole('link', { name: 'Ver horario' }).getAttribute('href')).toBe('/schedules?saved=h1');
  });

  describe('rename', () => {
    async function startRename() {
      const card = (await screen.findByRole('heading', { name: 'Mañanas' })).closest('article') as HTMLElement;
      fireEvent.click(within(card).getByRole('button', { name: 'Renombrar' }));
      return screen.getByRole('textbox', { name: 'Nombre del horario' }) as HTMLInputElement;
    }

    it('saves the new name with Enter', async () => {
      const calls = stubApi();
      renderPage();

      const input = await startRename();
      expect(input.value).toBe('Mañanas');

      fireEvent.change(input, { target: { value: '  Tardes  ' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await screen.findByRole('heading', { name: 'Tardes' })).toBeTruthy();
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/saved-schedules/h1',
        body: { name: 'Tardes' },
        keepalive: undefined,
      });
    });

    it('saves with the «Guardar nombre» button', async () => {
      stubApi();
      renderPage();

      const input = await startRename();
      fireEvent.change(input, { target: { value: 'Tardes' } });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));

      expect(await screen.findByRole('heading', { name: 'Tardes' })).toBeTruthy();
    });

    it('keeps the old name with Escape or «Cancelar»', async () => {
      const calls = stubApi();
      renderPage();

      const input = await startRename();
      fireEvent.change(input, { target: { value: 'Otro' } });
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(screen.getByRole('heading', { name: 'Mañanas' })).toBeTruthy();

      fireEvent.click(screen.getAllByRole('button', { name: 'Renombrar' })[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(screen.getByRole('heading', { name: 'Mañanas' })).toBeTruthy();
      expect(calls.some((call) => call.method === 'PATCH')).toBe(false);
    });

    it('does not send an empty name and says so', async () => {
      const calls = stubApi();
      renderPage();

      const input = await startRename();
      fireEvent.change(input, { target: { value: '   ' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await screen.findByText('El nombre no puede quedar vacío.')).toBeTruthy();
      expect(calls.some((call) => call.method === 'PATCH')).toBe(false);

      fireEvent.keyDown(input, { key: 'Escape' });
      expect(screen.getByRole('heading', { name: 'Mañanas' })).toBeTruthy();
    });

    it('goes back to the old name and explains when the server fails', async () => {
      stubApi({ failing: new Set(['PATCH']) });
      renderPage();

      const input = await startRename();
      fireEvent.change(input, { target: { value: 'Tardes' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await screen.findByText('No pudimos renombrar el horario. Inténtalo de nuevo.')).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Tardes' })).toBeNull();
    });
  });

  describe('delete', () => {
    it('hides the card, waits for the notice to expire, then sends DELETE', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const calls = stubApi();
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Eliminar Mañanas' }));

      expect(screen.queryByRole('heading', { name: 'Mañanas' })).toBeNull();
      expect(screen.getByRole('heading', { level: 1, name: '1 horario guardado' })).toBeTruthy();
      expect(screen.getByText('Eliminaste «Mañanas».')).toBeTruthy();
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);

      await act(async () => {
        vi.advanceTimersByTime(6500);
      });

      await waitFor(() =>
        expect(calls).toContainEqual({
          method: 'DELETE',
          path: '/saved-schedules/h1',
          body: undefined,
          keepalive: true,
        }),
      );
    });

    it('brings the card back with «Deshacer» without calling the server', async () => {
      const calls = stubApi();
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Eliminar Mañanas' }));
      fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

      expect(await screen.findByRole('heading', { name: 'Mañanas' })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 1, name: '2 horarios guardados' })).toBeTruthy();
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    });

    it('puts the card back and explains when DELETE fails', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      stubApi({ failing: new Set(['DELETE']) });
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Eliminar Mañanas' }));
      await act(async () => {
        vi.advanceTimersByTime(6500);
      });

      expect(await screen.findByRole('heading', { name: 'Mañanas' })).toBeTruthy();
      expect(await screen.findByText(/No pudimos eliminar «Mañanas»/)).toBeTruthy();
    });
  });

  it('invites the student to go to Horarios when nothing is saved', async () => {
    stubApi({ saved: [] });
    renderPage();

    expect(await screen.findByText('Aún no tienes horarios guardados.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a Horarios' }).getAttribute('href')).toBe('/schedules');
  });
});

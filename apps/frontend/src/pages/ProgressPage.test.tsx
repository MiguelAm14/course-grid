import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { ProgressPage } from './ProgressPage';

const subjects = [
  { subjectId: 's1', clave: 'MAT101', materia: 'Cálculo Diferencial', creditos: 5, approved: true },
  { subjectId: 's2', clave: 'MAT102', materia: 'Cálculo Integral', creditos: 5, approved: false },
  { subjectId: 's3', clave: 'MAT103', materia: 'Cálculo Vectorial', creditos: 4, approved: false },
  { subjectId: 's4', clave: 'FIS101', materia: 'Física', creditos: null, approved: false },
  { subjectId: 's5', clave: 'QUI101', materia: 'Química Orgánica', creditos: 4, approved: true },
];

function stubApi(options: { subjects?: typeof subjects; fail?: (path: string) => boolean; activeOfferings?: number } = {}) {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const path = url.replace(/^.*\/api/, '');
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method, path, body });

      if (method === 'PUT' && options.fail?.(path)) {
        return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
      }

      const payload = path === '/catalog/plans'
        ? [{ code: '1', name: 'Plan', subjects: 5, activeOfferings: options.activeOfferings ?? 5, lastSuccessAt: null }]
        : path.startsWith('/progress/subjects') && method === 'GET'
          ? { plan: '1', subjects: options.subjects ?? subjects }
          : path === '/preferences' ? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }
          : path === '/saved-schedules' ? []
          : { subjectId: path.split('/')[3], approved: body?.approved };

      return Promise.resolve({ ok: true, status: 200, json: async () => payload });
    }),
  );

  return calls;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <StudentDataProvider plan="1">
        <ProgressPage />
      </StudentDataProvider>
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('ProgressPage', () => {
  it('states how many subjects are approved', async () => {
    stubApi();
    renderPage();

    expect(await screen.findByRole('heading', { name: '2 de 5 materias aprobadas' })).toBeTruthy();
  });

  it('does not show credits while the portal data lacks them', async () => {
    stubApi();
    renderPage();

    expect(await screen.findByRole('radio', { name: 'Todas 5' })).toBeTruthy();
    expect(screen.queryByText(/créditos/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('filters with the segmented control and shows the counts', async () => {
    stubApi();
    renderPage();

    expect(await screen.findByRole('radio', { name: 'Todas 5' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Pendientes 3' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Aprobadas 2' })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Pendientes 3' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.queryByRole('checkbox', { name: 'Cálculo Diferencial' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Aprobadas 2' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('filters by text on name or key, ignoring accents', async () => {
    stubApi();
    renderPage();

    const input = await screen.findByRole('searchbox', { name: 'Filtrar por nombre o clave' });
    fireEvent.change(input, { target: { value: 'quimica' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);

    fireEvent.change(input, { target: { value: 'fis1' } });
    expect(screen.getByRole('checkbox', { name: 'Física' })).toBeTruthy();

    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText(/No encontramos materias/)).toBeTruthy();
  });

  it('marks one subject and saves it', async () => {
    const calls = stubApi();
    renderPage();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Cálculo Integral' }));

    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PUT',
        path: '/progress/subjects/s2/approval',
        body: { approved: true },
      }),
    );
    expect(await screen.findByText('Cambios guardados')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '3 de 5 materias aprobadas' })).toBeTruthy();
  });

  it('labels approved subjects with text and an icon, not only colour', async () => {
    stubApi();
    renderPage();

    const tile = (await screen.findByRole('checkbox', { name: 'Cálculo Diferencial' })).closest('label') as HTMLElement;

    expect(within(tile).getByText('Aprobada')).toBeTruthy();
    expect(tile.querySelector('svg')).toBeTruthy();
  });

  it('marks all the visible pending subjects in one go', async () => {
    const calls = stubApi();
    renderPage();

    fireEvent.change(await screen.findByRole('searchbox', { name: 'Filtrar por nombre o clave' }), {
      target: { value: 'calculo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Marcar las 2 como aprobadas' }));

    await waitFor(() => {
      const puts = calls.filter((call) => call.method === 'PUT');
      expect(puts.map((call) => call.path).sort()).toEqual([
        '/progress/subjects/s2/approval',
        '/progress/subjects/s3/approval',
      ]);
      expect(puts.every((call) => (call.body as { approved: boolean }).approved)).toBe(true);
    });
    expect(await screen.findByText('Cambios guardados')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '4 de 5 materias aprobadas' })).toBeTruthy();
  });

  it('says «Cambios guardados» even when the plan has no credit data', async () => {
    stubApi({ subjects: subjects.map((subject) => ({ ...subject, creditos: null })) });
    renderPage();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Cálculo Integral' }));

    expect(await screen.findByText('Cambios guardados')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('words the batch action in singular for one subject', async () => {
    stubApi();
    renderPage();

    fireEvent.change(await screen.findByRole('searchbox', { name: 'Filtrar por nombre o clave' }), {
      target: { value: 'vectorial' },
    });

    expect(screen.getByRole('button', { name: 'Marcar 1 como aprobada' })).toBeTruthy();
  });

  it('offers the batch action only while filtering by text', async () => {
    stubApi();
    renderPage();

    await screen.findByRole('searchbox', { name: 'Filtrar por nombre o clave' });
    expect(screen.queryByRole('button', { name: /Marcar las/ })).toBeNull();
  });

  it('undoes the ones that failed and says which', async () => {
    stubApi({ fail: (path) => path.includes('/s3/') });
    renderPage();

    fireEvent.change(await screen.findByRole('searchbox', { name: 'Filtrar por nombre o clave' }), {
      target: { value: 'calculo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Marcar las 2 como aprobadas' }));

    expect(await screen.findByText(/No se guardó: Cálculo Vectorial/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: '3 de 5 materias aprobadas' })).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Cálculo Vectorial' }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: 'Cálculo Integral' }) as HTMLInputElement).checked).toBe(true);
  });

  it('undoes a single change that could not be saved', async () => {
    stubApi({ fail: () => true });
    renderPage();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Física' }));

    expect(await screen.findByText(/No se guardó: Física/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Física' }) as HTMLInputElement).checked).toBe(false);
  });

  it('says there are no groups yet when the career has none loaded', async () => {
    stubApi({ subjects: [], activeOfferings: 0 });
    renderPage();

    expect(await screen.findByText(/Aún no hay grupos cargados para/)).toBeTruthy();
  });

  it('explains when the plan has no subjects', async () => {
    stubApi({ subjects: [] });
    renderPage();

    expect(await screen.findByText(/no tiene materias registradas/)).toBeTruthy();
  });
});

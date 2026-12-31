import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { PreferencesPage } from './PreferencesPage';

const plans = [{ code: '1', name: 'Plan A', subjects: 3, activeOfferings: 3, lastSuccessAt: null }];

const catalog = {
  plan: '1',
  query: '',
  subjects: [
    {
      subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', creditos: 4,
      profesores: [
        { professorId: 'p1', nombre: 'Ana' },
        { professorId: 'p2', nombre: 'Beto' },
      ],
    },
    { subjectId: 's2', clave: 'FIS101', materia: 'Física', creditos: 5, profesores: [{ professorId: 'p3', nombre: 'Carla' }] },
    { subjectId: 's3', clave: 'ALG101', materia: 'Álgebra', creditos: 5, profesores: [] },
  ],
};

const progress = {
  plan: '1',
  subjects: [
    { subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', creditos: 4, approved: false },
    { subjectId: 's2', clave: 'FIS101', materia: 'Física', creditos: 5, approved: false },
    { subjectId: 's3', clave: 'ALG101', materia: 'Álgebra', creditos: 5, approved: true },
  ],
};

const calculo = { subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', creditos: 4 };

function stubApi(options: { preferences?: unknown; fail?: (method: string, path: string) => boolean } = {}) {
  const calls: string[] = [];
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const path = url.replace(/^.*\/api/, '');
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${path}`);

    if (method !== 'GET' && options.fail?.(method, path)) {
      return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
    }

    const body = path === '/catalog/plans' ? plans
      : path.startsWith('/catalog/subjects') ? catalog
      : path.startsWith('/progress/subjects') ? progress
      : path === '/preferences' ? (options.preferences ?? { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } })
      : path === '/saved-schedules' ? []
      : {};
    const status = method === 'DELETE' ? 204 : 200;

    return Promise.resolve({ ok: true, status, json: async () => body });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/preferences']}>
      <StudentDataProvider plan="1">
        <Routes>
          <Route path="/preferences" element={<PreferencesPage />} />
          <Route path="/schedules" element={<p>Pantalla Horarios</p>} />
        </Routes>
      </StudentDataProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('PreferencesPage', () => {
  it('suggests pending subjects of the plan, leaving out approved ones', async () => {
    stubApi();
    renderPage();

    const heading = await screen.findByRole('heading', { name: 'Pendientes de tu plan' });
    const chips = within(heading.parentElement as HTMLElement).getAllByRole('button');

    expect(chips.map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Agregar Física',
      'Agregar Cálculo',
    ]);
  });

  it('adds a suggestion with one click and saves it', async () => {
    const calls = stubApi();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar Cálculo' }));

    expect(calls).toContain('PUT /preferences/subjects/s1');
    expect(await screen.findByText('Cambios guardados')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quitar Cálculo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Agregar Cálculo' })).toBeNull();
  });

  it('adds from the combobox, hiding approved subjects', async () => {
    const calls = stubApi();
    renderPage();

    const input = await screen.findByRole('combobox', { name: 'Agregar materia' });
    fireEvent.change(input, { target: { value: 'algebra' } });
    const listbox = () => screen.queryByRole('listbox', { name: /materia/i });
    expect(listbox()?.querySelector('[role="option"]') ?? null).toBeNull();
    expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('1 aprobada oculta'))).toBe(true);

    fireEvent.change(input, { target: { value: 'calculo' } });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option'));

    await waitFor(() => expect(calls).toContain('PUT /preferences/subjects/s1'));
  });

  it('shows each selected subject with its colour and professors count', async () => {
    stubApi({ preferences: { selectedSubjects: [calculo], exclusions: [], hours: { desde: null, hasta: null } } });
    renderPage();

    const item = (await screen.findByText('Cálculo', { selector: 'p' })).closest('li') as HTMLElement;

    expect(item.className).toMatch(/cg-hl-\d/);
    expect(within(item).getByRole('button', { name: 'Elegir profesores' })).toBeTruthy();
    expect(within(item).getByText('MAT101')).toBeTruthy();
    expect(screen.queryByText(/créditos/)).toBeNull();
  });

  it('excludes and re-includes a professor', async () => {
    const calls = stubApi({ preferences: { selectedSubjects: [calculo], exclusions: [], hours: { desde: null, hasta: null } } });
    renderPage();

    const toggle = await screen.findByRole('button', { name: 'Elegir profesores' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/Desmarca a los profesores que no quieres/)).toBeTruthy();
    expect(screen.getByText('Profesores: 2 de 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /^Beto/ }));
    await waitFor(() => expect(calls).toContain('PUT /preferences/subjects/s1/exclusions/p2'));
    expect(screen.getByText('Profesores: 1 de 2')).toBeTruthy();
    expect(screen.getByText('Excluido')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /^Beto/ }));
    await waitFor(() => expect(calls).toContain('DELETE /preferences/subjects/s1/exclusions/p2'));
    expect(screen.getByText('Profesores: 2 de 2')).toBeTruthy();
  });

  it('saves the class hours instead of a shift', async () => {
    const calls = stubApi();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Horas de clase' })).toBeTruthy();
    expect(screen.queryByText('Turno')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mañana' }));

    await waitFor(() => expect(calls).toContain('PUT /preferences/hours'));
    expect((screen.getByLabelText('Salgo antes de') as HTMLSelectElement).value).toBe('15:00');
    expect(screen.getByRole('button', { name: 'Mañana' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('undoes the class hours when the save fails', async () => {
    stubApi({ fail: (method, path) => method === 'PUT' && path === '/preferences/hours' });
    renderPage();

    fireEvent.change(await screen.findByLabelText('Entro después de'), {
      target: { value: '08:00' },
    });

    expect(
      await screen.findByText('No se guardaron tus horas de clase. Inténtalo de nuevo.'),
    ).toBeTruthy();
    expect((screen.getByLabelText('Entro después de') as HTMLSelectElement).value).toBe('');
  });

  it('removes a subject from the selection', async () => {
    const calls = stubApi({ preferences: { selectedSubjects: [calculo], exclusions: [], hours: { desde: null, hasta: null } } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Quitar Cálculo' }));

    expect(calls).toContain('DELETE /preferences/subjects/s1');
    expect(screen.queryByRole('button', { name: 'Quitar Cálculo' })).toBeNull();
  });

  it('undoes a change that could not be saved and explains it', async () => {
    stubApi({ fail: (method, path) => method === 'PUT' && path === '/preferences/subjects/s1' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar Cálculo' }));

    expect(await screen.findByText(/No se guardó «Cálculo»/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar Cálculo' })).toBeNull();
  });

  it('goes to the schedules with «Ver horarios», enabled only with a selection', async () => {
    stubApi({ preferences: { selectedSubjects: [calculo], exclusions: [], hours: { desde: null, hasta: null } } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ver horarios' }));

    expect(await screen.findByText('Pantalla Horarios')).toBeTruthy();
  });

  it('disables «Ver horarios» with an empty selection', async () => {
    stubApi();
    renderPage();

    const button = await screen.findByRole('button', { name: 'Ver horarios' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

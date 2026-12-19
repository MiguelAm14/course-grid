import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ToastProvider';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { SchedulesPage } from './SchedulesPage';

function section(id: string, subject: string, materia: string, dia: string, start: string, end: string) {
  return {
    offeringId: id,
    subjectId: subject,
    clave: subject.toUpperCase(),
    materia,
    seccion: 'A',
    professorId: 'p-ana',
    profesor: 'Ana',
    horarios: [{ dia, horaInicio: start, horaFin: end, salon: 'A-1' }],
  };
}

const generation = {
  combinations: [
    {
      id: 'c1',
      sections: [
        section('o-fis-a', 's-fis', 'Física', 'Lunes', '07:00', '08:00'),
        section('o-mat-a', 's-mat', 'Cálculo', 'Lunes', '09:00', '10:00'),
      ],
      overlaps: [],
    },
    {
      id: 'c2',
      sections: [
        section('o-fis-b', 's-fis', 'Física', 'Martes', '07:00', '08:00'),
        section('o-mat-b', 's-mat', 'Cálculo', 'Martes', '08:00', '09:00'),
      ],
      overlaps: [],
    },
  ],
  total: 3,
  returned: 2,
  truncated: true,
  emptyReason: null,
  totalWithoutFilters: 5,
  blockingFilters: [],
  ignoredPinnedOfferingIds: [],
};

/** A generation with no options; `totalWithoutFilters` says whether settings caused it. */
function none(overrides: Record<string, unknown> = {}) {
  return {
    combinations: [],
    total: 0,
    returned: 0,
    truncated: false,
    emptyReason: null,
    totalWithoutFilters: 0,
    blockingFilters: [],
    ignoredPinnedOfferingIds: [],
    ...overrides,
  };
}

const selected = {
  selectedSubjects: [
    { subjectId: 's-fis', clave: 'S-FIS', materia: 'Física', creditos: 4 },
    { subjectId: 's-mat', clave: 'S-MAT', materia: 'Cálculo', creditos: 5 },
  ],
  exclusions: [],
  hours: { desde: null, hasta: null },
};

interface Options {
  /** A value, or a function of the request body for answers that change. */
  generation?: unknown | ((body: Record<string, unknown>) => unknown);
  fullGeneration?: unknown;
  preferences?: unknown;
  saved?: unknown[];
  postStatus?: number;
}

function stubApi(options: Options = {}) {
  const calls: Array<{ method: string; path: string; body?: string }> = [];
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const path = url.replace(/^.*\/api/, '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path, body: init?.body as string | undefined });
    let body: unknown = null;
    let status = 200;

    if (path === '/catalog/plans') body = [];
    else if (path === '/preferences') body = options.preferences ?? selected;
    else if (path === '/saved-schedules' && method === 'GET') body = options.saved ?? [];
    else if (path === '/schedules/generate') {
      const request = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      const answer =
        typeof options.generation === 'function'
          ? options.generation(request)
          : (options.generation ?? generation);
      body = 'limit' in request ? (options.fullGeneration ?? generation) : answer;
    }
    else if (path === '/preferences/hours' && method === 'PUT') body = JSON.parse(String(init?.body));
    else if (path.includes('/exclusions/')) body = { subjectId: 's-mat', professorId: 'p-ana' };
    else if (path === '/saved-schedules' && method === 'POST') {
      status = options.postStatus ?? 201;
      body = {
        id: 'new-1',
        name: 'Sales a las 10:00, 1 h libre a la semana',
        createdAt: '2026-12-18T10:00:00.000Z',
        sections: generation.combinations[0].sections.map((s) => ({ ...s, isActive: true })),
      };
    } else if (path.startsWith('/saved-schedules/') && method === 'DELETE') {
      status = 204;
    } else status = 404;

    return Promise.resolve({ ok: status < 400, status, json: async () => body });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

/** jsdom has no media queries; this answers the «wide screen» one. */
function stubWide(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width: 1024px') ? wide : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

function generateBodies(calls: Array<{ path: string; body?: string }>) {
  return calls
    .filter((call) => call.path === '/schedules/generate')
    .map((call) => JSON.parse(call.body ?? '{}') as Record<string, unknown>);
}

function renderPage(url = '/schedules') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <StudentDataProvider>
          <Routes>
            <Route path="/schedules" element={<SchedulesPage />} />
            <Route path="/saved-schedules" element={<p>Pantalla Guardados</p>} />
            <Route path="/preferences" element={<p>Pantalla Materias</p>} />
          </Routes>
        </StudentDataProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('SchedulesPage', () => {
  it('generates on entry and shows option 1 of the total with key facts', async () => {
    const calls = stubApi();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Opción 1 de 3' })).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/schedules/generate')).toBe(true);
    const facts = document.querySelector('.cg-schedules__facts')?.textContent ?? '';
    expect(facts).toContain('Entras a las 7:00');
    expect(facts).toContain('Sales a las 10:00');
    expect(facts).toContain('1 h libre a la semana');
    expect(screen.getByText('Hora libre')).toBeTruthy();
    expect(screen.getByText('Mostramos las primeras 2 de 3 combinaciones.')).toBeTruthy();
  });

  it('changes option with the buttons and the arrow keys', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Opción siguiente' }));
    expect(screen.getByRole('heading', { name: 'Opción 2 de 3' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: 'Opción 1 de 3' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Opción 2 de 3' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Opción 1,/ }));
    expect(screen.getByRole('heading', { name: 'Opción 1 de 3' })).toBeTruthy();
  });

  it('marks an option with an overlap in the header, the calendar and the legend', async () => {
    const overlapping = {
      ...generation,
      combinations: [
        {
          id: 'c1',
          sections: [
            section('o-fis-a', 's-fis', 'Física', 'Lunes', '07:00', '09:00'),
            section('o-mat-a', 's-mat', 'Cálculo', 'Lunes', '08:00', '09:00'),
          ],
          overlaps: [
            {
              subjectId: 's-fis',
              materia: 'Física',
              otherSubjectId: 's-mat',
              dia: 'Lunes',
              horaInicio: '08:00',
              horaFin: '09:00',
              minutos: 60,
            },
          ],
        },
        generation.combinations[1],
      ],
    };
    stubApi({ generation: overlapping });
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    const header = document.querySelector('.cg-schedules__header') as HTMLElement;
    expect(within(header).getByText('Con empalme')).toBeTruthy();
    expect(within(header).getByRole('listitem').textContent).toBe(
      'Lunes de 8:00 a 9:00: Física pierde 1 h por Cálculo.',
    );
    expect(document.querySelectorAll('.cg-calendar__lost')).toHaveLength(1);

    const legend = screen.getByRole('region', { name: 'Materias de esta opción' });
    expect(within(legend).getByText('Pierde 1 h el lunes, de 8:00 a 9:00')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Opción 1,.*con empalme/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Opción siguiente' }));
    expect(screen.queryByText('Con empalme')).toBeNull();
  });

  it('lists each subject with its clave, professor, group, time and room', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    const legend = screen.getByRole('region', { name: 'Materias de esta opción' });
    const row = within(legend).getByRole('rowheader', { name: /^Cálculo/ }).closest('tr') as HTMLElement;
    const cells = within(row).getAllByRole('cell').map((cell) => cell.textContent);

    expect(within(legend).getByRole('rowheader', { name: /^Cálculo/ }).textContent).toBe('CálculoS-MAT');
    expect(cells).toEqual(['Ana', 'A', 'L 9:00–10:00', 'A-1', '']);
    expect(within(row).getByRole('button', { name: 'Acciones para Cálculo' })).toBeTruthy();
  });

  it('highlights the subject row when its bar is focused', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    const legend = screen.getByRole('region', { name: 'Materias de esta opción' });
    fireEvent.focus(screen.getByRole('button', { name: /^Cálculo, grupo A, Lunes/ }));

    const row = within(legend).getByRole('rowheader', { name: /^Cálculo/ }).closest('tr') as HTMLElement;
    expect(row.className).toContain('is-active');
  });

  it('saves with an automatic name, shows the saved state and can undo', async () => {
    const calls = stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('button', { name: 'Guardado' })).toBeTruthy();
    const post = calls.find((c) => c.method === 'POST' && c.path === '/saved-schedules');
    expect(JSON.parse(post!.body!)).toEqual({
      name: 'Sales a las 10:00, 1 h libre a la semana',
      offeringIds: ['o-fis-a', 'o-mat-a'],
    });
    expect(screen.getByRole('button', { name: 'Ver en Guardados' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Opción 1,.*guardado/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeTruthy();
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path === '/saved-schedules/new-1')).toBe(true),
    );
  });

  it('opens Guardados from the toast', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver en Guardados' }));

    expect(await screen.findByText('Pantalla Guardados')).toBeTruthy();
  });

  it('shows an already saved combination as saved on entry', async () => {
    stubApi({
      saved: [
        {
          id: 'h1',
          name: 'Previo',
          createdAt: '2026-12-01T10:00:00.000Z',
          sections: generation.combinations[0].sections.map((s) => ({ ...s, isActive: true })),
        },
      ],
    });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Guardado' })).toBeTruthy();
  });

  it('explains a failed save', async () => {
    stubApi({ postStatus: 500 });
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('No pudimos guardar el horario. Inténtalo de nuevo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy();
  });

  it('asks to choose subjects first when nothing is selected', async () => {
    const calls = stubApi({
      preferences: { selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } },
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Primero elige tus materias' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Elegir materias' }).getAttribute('href')).toBe('/preferences');
    expect(calls.some((c) => c.path === '/schedules/generate')).toBe(false);
  });

  it('shows the empty reason with a way to adjust', async () => {
    stubApi({ generation: none({ emptyReason: 'Las condiciones son demasiado estrictas.' }) });
    renderPage();

    expect(await screen.findByText('Las condiciones son demasiado estrictas.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustar selección' })).toBeTruthy();
  });

  it('loads every combination with «Ver las N» and keeps the current option', async () => {
    const full = {
      ...generation,
      combinations: [
        ...generation.combinations,
        {
          id: 'c3',
          sections: [
            section('o-fis-c', 's-fis', 'Física', 'Miércoles', '07:00', '08:00'),
            section('o-mat-c', 's-mat', 'Cálculo', 'Miércoles', '08:00', '09:00'),
          ],
        },
      ],
      returned: 3,
      truncated: false,
    };
    const calls = stubApi({ fullGeneration: full });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Opción siguiente' }));
    expect(screen.getByText('Opción 2 de 3')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Opción \d+, sales/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Ver las 3' }));

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Opción \d+, sales/ })).toHaveLength(3),
    );
    expect(screen.getByText('Opción 2 de 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver las 3' })).toBeNull();

    const generate = calls.filter((call) => call.path === '/schedules/generate');
    expect(generate).toHaveLength(2);
    expect(JSON.parse(generate[1].body as string)).toEqual({
      sort: null,
      maxFreeMinutes: null,
      blockedTimes: [],
      droppedSubjectIds: [],
      pinnedOfferingIds: [],
      overlapSubjectIds: [],
      limit: 3,
    });
  });

  it('explains and keeps the loaded options when loading all of them fails', async () => {
    const calls = stubApi();
    renderPage();
    await screen.findByRole('button', { name: 'Ver las 3' });

    const original = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) =>
      init?.body && String(init.body).includes('limit')
        ? Promise.resolve({ ok: false, status: 500, json: async () => ({}) })
        : original(url, init),
    ));
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 3' }));

    expect(await screen.findByText(/No pudimos cargar todas las opciones/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Opción \d+, sales/ })).toHaveLength(2);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('shows the settings panel next to the option on a wide screen', async () => {
    stubWide(true);
    const calls = stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    const panel = screen.getByRole('complementary', { name: 'Ajustes' });
    expect(within(panel).getByRole('status').textContent).toBe('3 de 5 opciones los cumplen');
    expect(generateBodies(calls)[0]).toEqual({
      sort: null,
      maxFreeMinutes: null,
      blockedTimes: [],
      droppedSubjectIds: [],
      pinnedOfferingIds: [],
      overlapSubjectIds: [],
    });

    fireEvent.click(within(panel).getByRole('button', { name: /^Ordenar/ }));
    fireEvent.click(within(panel).getByRole('radio', { name: 'Sales más temprano' }));

    await waitFor(() => expect(generateBodies(calls)).toHaveLength(2));
    expect(generateBodies(calls)[1].sort).toBe('EARLIEST_EXIT');

    fireEvent.click(within(panel).getByRole('button', { name: 'Ocultar ajustes' }));
    expect(screen.queryByRole('complementary', { name: 'Ajustes' })).toBeNull();
    expect(document.querySelector('.cg-schedules__summary')?.textContent).toContain(
      '3 de 5 opciones, con 1 ajuste',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar ajustes' }));
    expect(screen.getByRole('complementary', { name: 'Ajustes' })).toBeTruthy();
  });

  it('draws a blocked time on the calendar once the answer comes back', async () => {
    stubWide(true);
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });
    expect(document.querySelector('.cg-calendar__blocked')).toBeNull();

    const panel = screen.getByRole('complementary', { name: 'Ajustes' });
    fireEvent.click(within(panel).getByRole('button', { name: /^Horas apartadas/ }));
    fireEvent.click(within(panel).getByRole('button', { name: '+ Apartar un horario' }));
    fireEvent.change(within(panel).getByLabelText('Desde'), { target: { value: '08:00' } });
    fireEvent.change(within(panel).getByLabelText('Hasta'), { target: { value: '09:00' } });
    // A new blocked time starts with no days; nothing is set aside until one is picked.
    fireEvent.click(within(panel).getByRole('button', { name: 'Lunes', exact: true }));

    await waitFor(() =>
      expect(document.querySelector('.cg-calendar__blocked')?.textContent).toBe('Apartado, 8:00 a 9:00'),
    );
  });

  it('asks only once for several quick changes', async () => {
    stubWide(true);
    const calls = stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    const panel = screen.getByRole('complementary', { name: 'Ajustes' });
    fireEvent.click(within(panel).getByRole('button', { name: /^Horas libres/ }));
    fireEvent.click(within(panel).getByRole('radio', { name: 'Hasta' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Una hora más' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Una hora más' }));

    await waitFor(() => expect(generateBodies(calls)).toHaveLength(2));
    expect(generateBodies(calls)[1].maxFreeMinutes).toBe(480);
  });

  it('opens the settings as a dialog on a phone', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    expect(screen.queryByRole('complementary', { name: 'Ajustes' })).toBeNull();
    const change = screen.getByRole('button', { name: 'Cambiar ajustes' });
    change.focus();
    fireEvent.click(change);

    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'Ver las 3 opciones' })).toBeTruthy();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar ajustes' }));
  });

  it('names the settings that leave no options and removes one', async () => {
    stubWide(true);
    const calls = stubApi({
      preferences: { ...selected, hours: { desde: null, hasta: '13:00' } },
      generation: none({
        totalWithoutFilters: 5,
        blockingFilters: [{ kind: 'HOURS_TO', index: null, offeringId: null, totalWithout: 4 }],
      }),
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Ninguna opción cumple todo' })).toBeTruthy();
    expect(screen.getByText('Salgo antes de 13:00')).toBeTruthy();
    expect(screen.getByText('Sin este ajuste hay 4 opciones')).toBeTruthy();
    const panel = screen.getByRole('complementary', { name: 'Ajustes' });
    expect(within(panel).getByRole('button', { name: /^Horas de clase/ }).textContent).toContain(
      'Deja 0 opciones',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Quitar este ajuste' }));

    await waitFor(() =>
      expect(calls.some((c) => c.method === 'PUT' && c.path === '/preferences/hours')).toBe(true),
    );
    const put = calls.find((c) => c.method === 'PUT' && c.path === '/preferences/hours');
    expect(JSON.parse(put!.body!)).toEqual({ desde: null, hasta: null });
    await waitFor(() => expect(generateBodies(calls)).toHaveLength(2));
  });

  it('pins a group and excludes a professor from the subject menu', async () => {
    const calls = stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Acciones para Cálculo' }));
    const menu = screen.getByRole('menu', { name: 'Acciones para Cálculo' });
    expect(within(menu).getByRole('menuitemcheckbox', { name: /Permitir empalme/ }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(within(menu).getByRole('menuitem', { name: /^Fijar el grupo A/ }));

    await waitFor(() => expect(generateBodies(calls)).toHaveLength(2));
    expect(generateBodies(calls)[1].pinnedOfferingIds).toEqual(['o-mat-a']);
    const legend = screen.getByRole('region', { name: 'Materias de esta opción' });
    const row = within(legend).getByRole('rowheader', { name: /^Cálculo/ }).closest('tr') as HTMLElement;
    expect(row.textContent).toContain('Grupo fijo');

    fireEvent.click(screen.getByRole('button', { name: 'Acciones para Cálculo' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Excluir a Ana/ }));

    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.method === 'PUT' && c.path === '/preferences/subjects/s-mat/exclusions/p-ana',
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('Excluiste a Ana de Cálculo.')).toBeTruthy();
  });

  it('tells when a pinned group is no longer offered', async () => {
    stubWide(true);
    stubApi({
      generation: (body: Record<string, unknown>) =>
        (body.pinnedOfferingIds as string[] | undefined)?.length
          ? { ...generation, ignoredPinnedOfferingIds: ['o-mat-a'] }
          : generation,
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    fireEvent.click(screen.getByRole('button', { name: 'Acciones para Cálculo' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Fijar el grupo A/ }));

    expect(
      await screen.findByText('Soltamos el grupo A de Cálculo: ya no está en la oferta.'),
    ).toBeTruthy();
  });

  it('shows a saved schedule in the full calendar with ?saved=<id>', async () => {
    const calls = stubApi({
      saved: [
        {
          id: 'h1',
          name: 'Mi favorito',
          createdAt: '2026-12-01T10:00:00.000Z',
          sections: generation.combinations[1].sections.map((s) => ({ ...s, isActive: true })),
        },
      ],
    });
    renderPage('/schedules?saved=h1');

    expect(await screen.findByRole('heading', { name: 'Mi favorito' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a Guardados' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Acciones para/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cambiar ajustes' })).toBeNull();
    expect(calls.some((c) => c.path === '/schedules/generate')).toBe(false);
  });

  it('remembers on the device that schedules were viewed', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Opción 1 de 3' });

    expect(window.localStorage.getItem('cg-schedules-viewed')).toBe('1');
  });
});

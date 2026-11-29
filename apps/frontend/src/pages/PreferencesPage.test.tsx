import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreferencesPage } from './PreferencesPage';

const plans = [
  {
    code: 'a',
    name: 'Plan A',
    subjects: 2,
    activeOfferings: 0,
    lastSuccessAt: null,
  },
];

const emptyPreferences = {
  selectedSubjects: [],
  exclusions: [],
  shift: 'ANY' as const,
};

const searchResults = {
  plan: 'a',
  query: 'cal',
  subjects: [
    {
      subjectId: 'subject-1',
      clave: 'MAT101',
      materia: 'Cálculo',
      creditos: 4,
      profesores: [{ professorId: 'professor-1', nombre: 'Ana' }],
    },
  ],
};

const catalogResults = {
  plan: 'a',
  query: '',
  subjects: [
    {
      subjectId: 'subject-1',
      clave: 'MAT101',
      materia: 'Cálculo',
      creditos: 4,
      profesores: [
        { professorId: 'professor-1', nombre: 'Ana' },
        { professorId: 'professor-2', nombre: 'Beto' },
      ],
    },
  ],
};

const selectedPreferences = {
  selectedSubjects: [
    {
      subjectId: 'subject-1',
      clave: 'MAT101',
      materia: 'Cálculo',
      creditos: 4,
    },
  ],
  exclusions: [],
  shift: 'ANY' as const,
};

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

function stubFetch(options?: {
  preferences?: unknown;
  searchResults?: unknown;
  catalogResults?: unknown;
}) {
  const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (url.endsWith('/catalog/plans')) {
      return Promise.resolve(jsonResponse(plans));
    }

    if (url.endsWith('/preferences')) {
      return Promise.resolve(
        jsonResponse(options?.preferences ?? emptyPreferences),
      );
    }

    if (url.includes('/catalog/subjects')) {
      const isSearch = url.includes('&q=');
      const body = isSearch
        ? (options?.searchResults ?? searchResults)
        : (options?.catalogResults ?? searchResults);

      return Promise.resolve(jsonResponse(body));
    }

    if (url.includes('/preferences/subjects/')) {
      return Promise.resolve(
        init?.method === 'DELETE'
          ? { ok: true, status: 204 }
          : jsonResponse({ subjectId: 'subject-1' }),
      );
    }

    if (url.endsWith('/preferences/shift')) {
      const body =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { shift?: string })
          : {};

      return Promise.resolve(jsonResponse({ shift: body.shift ?? 'ANY' }));
    }

    return Promise.reject(new Error(`Unexpected request: ${url}`));
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('PreferencesPage', () => {
  it('searches subjects and adds one to the cart', async () => {
    const fetchMock = stubFetch();

    render(<PreferencesPage />);

    expect(
      await screen.findByText('Aún no has agregado materias.'),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar materia'), {
      target: { value: 'cal' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    const addButton = await screen.findByRole('button', {
      name: 'Agregar Cálculo',
    });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/catalog/subjects?plan=a&q=cal',
        expect.anything(),
      ),
    );

    fireEvent.click(addButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/subjects/subject-1',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Quitar Cálculo' }),
    ).toBeTruthy();
  });

  it('adds a subject selected from the combobox', async () => {
    const fetchMock = stubFetch();

    render(<PreferencesPage />);

    await screen.findByText('Aún no has agregado materias.');

    fireEvent.change(screen.getByLabelText('Buscar materia'), {
      target: { value: 'cal' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    const combo = await screen.findByRole('combobox', {
      name: 'Seleccionar materia',
    });
    fireEvent.change(combo, { target: { value: 'subject-1' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'Agregar seleccionada' }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/subjects/subject-1',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Quitar Cálculo' }),
    ).toBeTruthy();
  });

  it('removes a subject from the persisted cart', async () => {
    const fetchMock = stubFetch({
      preferences: {
        ...emptyPreferences,
        selectedSubjects: [
          {
            subjectId: 'subject-1',
            clave: 'MAT101',
            materia: 'Cálculo',
            creditos: 4,
          },
        ],
      },
    });

    render(<PreferencesPage />);

    const removeButton = await screen.findByRole('button', {
      name: 'Quitar Cálculo',
    });
    fireEvent.click(removeButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/subjects/subject-1',
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    expect(screen.queryByRole('button', { name: 'Quitar Cálculo' })).toBeNull();
  });

  it('excludes a professor from a selected subject', async () => {
    const fetchMock = stubFetch({
      preferences: selectedPreferences,
      catalogResults,
    });

    render(<PreferencesPage />);

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Excluir Ana',
    });
    fireEvent.click(checkbox);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/subjects/subject-1/exclusions/professor-1',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
    expect(
      await screen.findByRole('checkbox', { name: 'Habilitar Ana' }),
    ).toBeTruthy();
  });

  it('reenables an excluded professor', async () => {
    const fetchMock = stubFetch({
      preferences: {
        ...selectedPreferences,
        exclusions: [
          {
            subjectId: 'subject-1',
            profesores: [{ professorId: 'professor-1', nombre: 'Ana' }],
          },
        ],
      },
      catalogResults,
    });

    render(<PreferencesPage />);

    const checkbox = (await screen.findByRole('checkbox', {
      name: 'Habilitar Ana',
    })) as HTMLInputElement;

    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/subjects/subject-1/exclusions/professor-1',
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    expect(
      await screen.findByRole('checkbox', { name: 'Excluir Ana' }),
    ).toBeTruthy();
  });

  it('renders the persisted shift and updates it', async () => {
    const fetchMock = stubFetch({
      preferences: { ...emptyPreferences, shift: 'AFTERNOON' },
    });

    render(<PreferencesPage />);

    const afternoon = (await screen.findByRole('radio', {
      name: 'Solo tarde',
    })) as HTMLInputElement;
    expect(afternoon.checked).toBe(true);

    const morning = screen.getByRole('radio', {
      name: 'Solo mañana',
    }) as HTMLInputElement;

    fireEvent.click(morning);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/preferences/shift',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ shift: 'MORNING' }),
        }),
      ),
    );
    expect(morning.checked).toBe(true);
  });
});

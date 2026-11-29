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

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

function stubFetch(options?: {
  preferences?: unknown;
  searchResults?: unknown;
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
      return Promise.resolve(
        jsonResponse(options?.searchResults ?? searchResults),
      );
    }

    if (url.includes('/preferences/subjects/')) {
      return Promise.resolve(
        init?.method === 'DELETE'
          ? { ok: true, status: 204 }
          : jsonResponse({ subjectId: 'subject-1' }),
      );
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
});

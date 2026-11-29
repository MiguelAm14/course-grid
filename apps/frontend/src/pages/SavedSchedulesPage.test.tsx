import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SavedSchedulesPage } from './SavedSchedulesPage';

const schedules = [
  {
    id: 'saved-1',
    name: 'Opción A',
    createdAt: '2026-11-29T12:00:00.000Z',
    sections: [
      {
        offeringId: 'fis-a',
        subjectId: 'subject-fis',
        clave: 'FIS201',
        materia: 'Física',
        seccion: 'A',
        profesor: 'Ana',
        horarios: [
          {
            dia: 'Lunes',
            horaInicio: '09:00',
            horaFin: '10:00',
            salon: 'F-A',
          },
        ],
        isActive: true,
      },
      {
        offeringId: 'mat-b',
        subjectId: 'subject-mat',
        clave: 'MAT101',
        materia: 'Cálculo',
        seccion: 'B',
        profesor: 'Ana',
        horarios: [
          {
            dia: 'Martes',
            horaInicio: '09:00',
            horaFin: '10:00',
            salon: 'M-B',
          },
        ],
        isActive: true,
      },
    ],
  },
  {
    id: 'saved-2',
    name: 'Opción B',
    createdAt: '2026-11-28T12:00:00.000Z',
    sections: [
      {
        offeringId: 'mat-a',
        subjectId: 'subject-mat',
        clave: 'MAT101',
        materia: 'Cálculo',
        seccion: 'A',
        profesor: 'Carla',
        horarios: [
          {
            dia: 'Lunes',
            horaInicio: '09:00',
            horaFin: '10:00',
            salon: 'M-A',
          },
        ],
        isActive: false,
      },
    ],
  },
];

function stubFetch(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('SavedSchedulesPage', () => {
  it('renders the saved schedules with their weekly grid', async () => {
    stubFetch(schedules);

    render(
      <MemoryRouter>
        <SavedSchedulesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Opción A')).toBeTruthy();
    expect(screen.getByText('Opción B')).toBeTruthy();
    expect(screen.getAllByText('FIS201').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lunes').length).toBeGreaterThan(0);
    expect(screen.getByText(/Oferta inactiva/)).toBeTruthy();
  });

  it('shows an empty state with a link to generate schedules', async () => {
    stubFetch([]);

    render(
      <MemoryRouter>
        <SavedSchedulesPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Aún no tienes horarios guardados.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Generar horarios' }).getAttribute(
        'href',
      ),
    ).toBe('/schedules');
  });

  it('deletes a saved schedule', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) => {
        if (init?.method === 'DELETE') {
          return Promise.resolve({ ok: true, status: 204 });
        }

        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => schedules,
        });
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <SavedSchedulesPage />
      </MemoryRouter>,
    );

    await screen.findByText('Opción A');
    fireEvent.click(
      screen.getByRole('button', { name: 'Eliminar Opción A' }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/saved-schedules/saved-1',
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    expect(screen.queryByText('Opción A')).toBeNull();
    expect(screen.getByText('Opción B')).toBeTruthy();
  });
});

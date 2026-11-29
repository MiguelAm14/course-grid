import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchedulesPage } from './SchedulesPage';

const generation = {
  combinations: [
    {
      id: 'fis-a|mat-b',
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
        },
      ],
    },
    {
      id: 'fis-b|mat-a',
      sections: [
        {
          offeringId: 'fis-b',
          subjectId: 'subject-fis',
          clave: 'FIS201',
          materia: 'Física',
          seccion: 'B',
          profesor: 'Beto',
          horarios: [
            {
              dia: 'Miércoles',
              horaInicio: '09:00',
              horaFin: '10:00',
              salon: 'F-B',
            },
          ],
        },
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
        },
      ],
    },
  ],
  total: 3,
  returned: 2,
  truncated: true,
  emptyReason: null,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('SchedulesPage', () => {
  it('requests a generation and renders the combinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => generation,
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SchedulesPage />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Generar horarios' }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/schedules/generate',
        expect.objectContaining({ method: 'POST' }),
      ),
    );

    expect(await screen.findByText('Combinación 1')).toBeTruthy();
    expect(screen.getByText('Combinación 2')).toBeTruthy();
    expect((await screen.findAllByText('Física')).length).toBe(2);
    expect(screen.getByText(/Mostrando 2 de 3 combinaciones/)).toBeTruthy();
  });

  it('shows the empty reason and allows retrying', async () => {
    const emptyReason =
      'Las condiciones son demasiado estrictas y no producen combinaciones sin empalmes. Ajusta tus filtros o materias.';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        combinations: [],
        total: 0,
        returned: 0,
        truncated: false,
        emptyReason,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SchedulesPage />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Generar horarios' }),
    );

    expect(await screen.findByText(emptyReason)).toBeTruthy();
    expect(
      screen.getByText('Ajusta tus filtros o materias y vuelve a generar.'),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Generar horarios' }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('saves a combination with the chosen name', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/schedules/generate')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => generation,
        });
      }

      if (url.endsWith('/saved-schedules')) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            id: 'saved-1',
            name: 'Opción A',
            createdAt: '2026-11-29T12:00:00.000Z',
            sections: [],
          }),
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SchedulesPage />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Generar horarios' }),
    );
    await screen.findByText('Combinación 1');

    fireEvent.change(screen.getByLabelText('Nombre del horario'), {
      target: { value: 'Opción A' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar combinación 1' }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/saved-schedules',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'Opción A',
            offeringIds: ['fis-a', 'mat-b'],
          }),
        }),
      ),
    );
    expect(await screen.findByText('Horario guardado.')).toBeTruthy();
  });
});

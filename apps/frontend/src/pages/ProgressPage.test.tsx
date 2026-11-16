import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressPage } from './ProgressPage';

const plan = {
  code: 'a',
  name: 'Plan A',
  subjects: 2,
  activeOfferings: 0,
  lastSuccessAt: null,
};

const progress = {
  plan: 'a',
  subjects: [
    {
      subjectId: 'subject-1',
      clave: 'MAT101',
      materia: 'Cálculo',
      creditos: 4,
      approved: false,
    },
    {
      subjectId: 'subject-2',
      clave: 'FIS201',
      materia: 'Física',
      creditos: null,
      approved: true,
    },
  ],
};

function mockFetch(approval: { subjectId: string; approved: boolean }) {
  return vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [plan],
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => progress,
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => approval,
    });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ProgressPage', () => {
  it('renders the subject grid with its approval state', async () => {
    vi.stubGlobal('fetch', mockFetch({ subjectId: 'subject-1', approved: true }));

    render(<ProgressPage />);

    expect(await screen.findByText('Cálculo')).toBeTruthy();
    expect(screen.getByText('Física')).toBeTruthy();
    expect(
      (screen.getByRole('checkbox', { name: 'Cálculo' }) as HTMLInputElement)
        .checked,
    ).toBe(false);
    expect(
      (screen.getByRole('checkbox', { name: 'Física' }) as HTMLInputElement)
        .checked,
    ).toBe(true);

    expect(screen.getByText('Cálculo').closest('li')?.className).toContain(
      'pending',
    );
    expect(screen.getByText('Física').closest('li')?.className).toContain(
      'approved',
    );
    expect(screen.getByText('Pendiente')).toBeTruthy();
    expect(screen.getByText('Aprobada')).toBeTruthy();
  });

  it('shows an empty state when the plan has no subjects', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => [{ ...plan, subjects: 0 }],
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ plan: 'a', subjects: [] }),
        }),
    );

    render(<ProgressPage />);

    expect(
      await screen.findByText('Este plan no tiene materias registradas.'),
    ).toBeTruthy();
  });

  it('marks a subject optimistically and persists the change', async () => {
    const fetchMock = mockFetch({ subjectId: 'subject-1', approved: true });
    vi.stubGlobal('fetch', fetchMock);

    render(<ProgressPage />);

    const checkbox = (await screen.findByRole('checkbox', {
      name: 'Cálculo',
    })) as HTMLInputElement;

    fireEvent.click(checkbox);

    expect(checkbox.checked).toBe(true);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/progress/subjects/subject-1/approval',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ approved: true }),
        }),
      ),
    );
  });

  it('unmarks a subject with approved=false', async () => {
    const fetchMock = mockFetch({ subjectId: 'subject-2', approved: false });
    vi.stubGlobal('fetch', fetchMock);

    render(<ProgressPage />);

    const checkbox = (await screen.findByRole('checkbox', {
      name: 'Física',
    })) as HTMLInputElement;

    fireEvent.click(checkbox);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/progress/subjects/subject-2/approval',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ approved: false }),
        }),
      ),
    );
  });
});

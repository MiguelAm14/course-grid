import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentDataProvider } from './StudentDataProvider';
import { useStudentData } from './student-data-context';
import type { StudentDataValue } from './student-data-context';

const plans = [
  { code: '2', name: 'Plan 2', subjects: 3, activeOfferings: 1, lastSuccessAt: null },
  {
    code: '1',
    name: 'Plan 1',
    subjects: 3,
    activeOfferings: 4,
    lastSuccessAt: '2026-12-15T10:00:00.000Z',
  },
];

const progress = {
  plan: '1',
  subjects: [
    { subjectId: 's1', clave: 'A1', materia: 'Álgebra', creditos: 5, approved: true },
    { subjectId: 's2', clave: 'B2', materia: 'Física', creditos: 4, approved: false },
  ],
};

const preferences = {
  selectedSubjects: [{ subjectId: 's2', clave: 'B2', materia: 'Física', creditos: 4 }],
  exclusions: [],
  hours: { desde: null, hasta: null },
};

const saved = [
  {
    id: 'h1',
    name: 'Sales a las 14:00, sin huecos',
    createdAt: '2026-12-16T12:00:00.000Z',
    sections: [
      {
        offeringId: 'o1',
        subjectId: 's2',
        clave: 'B2',
        materia: 'Física',
        seccion: 'A',
        profesor: 'Ana',
        horarios: [],
        isActive: false,
      },
    ],
  },
];

function json(body: unknown, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  });
}

function stubApi(overrides: Record<string, () => Promise<unknown>> = {}) {
  const fetchMock = vi.fn((url: string) => {
    const path = url.replace(/^.*\/api/, '');

    for (const [prefix, handler] of Object.entries(overrides)) {
      if (path.startsWith(prefix)) {
        return handler();
      }
    }

    if (path === '/catalog/plans') return json(plans);
    if (path.startsWith('/progress/subjects')) return json(progress);
    if (path === '/preferences') return json(preferences);
    if (path === '/saved-schedules') return json(saved);
    return json({}, false);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const probe: { current: StudentDataValue | null } = { current: null };

function Probe() {
  const data = useStudentData();
  useEffect(() => {
    probe.current = data;
  });
  return (
    <p>
      {data.approvedCount}/{data.selectedCount}/{data.savedCount}/
      {String(data.hasInactiveSaved)}
    </p>
  );
}

function renderProvider() {
  return render(
    <StudentDataProvider plan="1">
      <Probe />
    </StudentDataProvider>,
  );
}

describe('StudentDataProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    probe.current = null;
  });

  it('loads plan, progress, preferences and saved schedules', async () => {
    const fetchMock = stubApi();
    renderProvider();

    await screen.findByText('1/1/1/true');

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.endsWith('/progress/subjects'))).toBe(true);
    await waitFor(() => {
      expect(probe.current?.plan?.code).toBe('1');
      expect(probe.current?.loading).toEqual({
        plan: false,
        progress: false,
        preferences: false,
        saved: false,
      });
    });
  });

  it('refreshes a single resource', async () => {
    const fetchMock = stubApi();
    renderProvider();
    await screen.findByText('1/1/1/true');
    fetchMock.mockClear();

    await act(async () => {
      await probe.current?.refresh('saved');
    });

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/\/saved-schedules$/);
  });

  it('applies optimistic updates', async () => {
    stubApi();
    renderProvider();
    await screen.findByText('1/1/1/true');

    act(() => {
      probe.current?.setSaved(() => []);
      probe.current?.setProgress((subjects) =>
        subjects.map((subject) => ({ ...subject, approved: true })),
      );
      probe.current?.setPreferences((current) => ({ ...current, selectedSubjects: [] }));
    });

    expect(screen.getByText('2/0/0/false')).toBeTruthy();
  });

  it('keeps the other resources when one fails', async () => {
    stubApi({ '/saved-schedules': () => json({}, false) });
    renderProvider();

    await waitFor(() => expect(probe.current?.loading.saved).toBe(false));
    await screen.findByText('1/1/0/false');
    expect(probe.current?.errors.saved).toContain('horarios guardados');
    expect(probe.current?.errors.progress).toBeUndefined();
  });

  it('starts over when the career of the account changes', async () => {
    const fetchMock = stubApi();
    const { rerender } = render(
      <StudentDataProvider key="1" plan="1">
        <Probe />
      </StudentDataProvider>,
    );
    await screen.findByText('1/1/1/true');
    fetchMock.mockClear();

    stubApi({
      '/preferences': () =>
        json({ selectedSubjects: [], exclusions: [], hours: { desde: null, hasta: null } }),
      '/saved-schedules': () => json([]),
    });
    rerender(
      <StudentDataProvider key="2" plan="2">
        <Probe />
      </StudentDataProvider>,
    );

    await screen.findByText('1/0/0/false');
    await waitFor(() => expect(probe.current?.plan?.code).toBe('2'));
  });
});

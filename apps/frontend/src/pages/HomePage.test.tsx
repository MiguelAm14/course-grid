import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { HomePage } from './HomePage';

const section = (active: boolean) => ({
  offeringId: 'o1', subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', seccion: 'A',
  profesor: 'Ana', isActive: active,
  horarios: [{ dia: 'Lunes', horaInicio: '08:00', horaFin: '10:00', salon: 'A1' }],
});

function stubApi(options: {
  approved?: boolean; selected?: boolean; saved?: boolean; inactive?: boolean; lastSuccessAt?: string | null;
  planName?: string | null; activeOfferings?: number;
}) {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = url.replace(/^.*\/api/, '');
    const body = path === '/catalog/plans'
      ? [{ code: '1', name: options.planName === undefined ? 'INGENIERIA INDUSTRIAL' : options.planName, subjects: 1, activeOfferings: options.activeOfferings ?? 1, lastSuccessAt: options.lastSuccessAt ?? null }]
      : path.startsWith('/progress/subjects')
        ? { plan: '1', subjects: [{ subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', creditos: 4, approved: !!options.approved }] }
        : path === '/preferences'
          ? { selectedSubjects: options.selected ? [{ subjectId: 's1', clave: 'MAT101', materia: 'Cálculo', creditos: 4 }] : [], exclusions: [], hours: { desde: null, hasta: null } }
          : path === '/saved-schedules'
            ? options.saved
              ? [{ id: 'h1', name: 'Sales a las 14:00', createdAt: '2026-12-10T12:00:00Z', sections: [section(!options.inactive)] }]
              : []
            : {};
    return Promise.resolve({ ok: true, status: 200, json: async () => body });
  }));
}

function renderHome() {
  return render(
    <MemoryRouter>
      <StudentDataProvider plan="1">
        <HomePage />
      </StudentDataProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('HomePage', () => {
  it('shows the four steps for a student with no data, the first one as current', async () => {
    stubApi({});
    renderHome();

    const items = await screen.findAllByRole('listitem');
    const steps = items.filter((item) => item.className.includes('cg-steps__item'));

    expect(steps.map((step) => within(step).getByRole('heading').textContent)).toEqual([
      'Marca tu avance',
      'Elige tus materias',
      'Revisa tus horarios',
      'Guarda tus favoritos',
    ]);
    expect(steps.map((step) => within(step).getByText(/Siguiente paso|Pendiente|Listo/).textContent)).toEqual([
      'Siguiente paso',
      'Pendiente',
      'Pendiente',
      'Pendiente',
    ]);
    expect(within(steps[0]).getByRole('link').className).toContain('cg-button--primary');
    expect(within(steps[1]).getByRole('link').className).not.toContain('cg-button');
    expect(within(steps[0]).getByText('Aún no marcas materias aprobadas.')).toBeTruthy();
  });

  it('lists the selected subjects next to the steps', async () => {
    stubApi({ selected: true });
    renderHome();

    expect(await screen.findByRole('heading', { name: 'Tu próximo semestre' })).toBeTruthy();
    const aside = screen.getByRole('complementary');
    expect(within(aside).getByText('Cálculo')).toBeTruthy();
    expect(within(aside).getByRole('link', { name: 'Editar materias' }).getAttribute('href')).toBe('/preferences');
  });

  it('moves the current step forward as data appears', async () => {
    stubApi({ approved: true, selected: true });
    renderHome();

    const heading = await screen.findByRole('heading', { name: 'Revisa tus horarios' });
    const item = heading.closest('li') as HTMLElement;

    expect(within(item).getByText('Siguiente paso')).toBeTruthy();
    expect(within(item).getByRole('link', { name: /Ver horarios/ }).getAttribute('href')).toBe('/schedules');
    expect(screen.getByText('1 de 1 materia aprobada.')).toBeTruthy();
    expect(screen.getByText('1 materia, a cualquier hora.')).toBeTruthy();
  });

  it('shows the summary with the latest saved schedule when everything is done', async () => {
    stubApi({ approved: true, selected: true, saved: true });
    renderHome();

    expect(await screen.findByRole('heading', { name: 'Todo listo para tu próximo semestre' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Último horario guardado' })).toBeTruthy();
    expect(screen.getByText('Sales a las 14:00')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver horario' }).getAttribute('href')).toBe('/schedules?saved=h1');
    expect(screen.getByRole('img', { name: /Horario Sales a las 14:00/ })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns when a saved schedule has a group that is no longer offered', async () => {
    stubApi({ approved: true, selected: true, saved: true, inactive: true });
    renderHome();

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toContain('1 de tus horarios guardados tiene un grupo que ya no existe');
    expect(within(alert).getByRole('link', { name: 'Revisar guardados' }).getAttribute('href')).toBe('/saved-schedules');
  });

  it('shows when the portal offer was last updated', async () => {
    stubApi({ lastSuccessAt: '2026-12-15T10:00:00Z' });
    renderHome();

    expect(await screen.findByText('Oferta de Ingeniería Industrial actualizada el 15 de diciembre de 2026.')).toBeTruthy();
  });

  it('shows the career over the title', async () => {
    stubApi({});
    renderHome();

    const title = await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Ingeniería Industrial', { selector: 'p' })).toBeTruthy();
    expect(title.textContent).toBe('Tu próximo semestre');
  });

  it('tells a career without groups that none are loaded yet, as information', async () => {
    stubApi({ activeOfferings: 0, planName: 'INGENIERIA QUIMICA' });
    renderHome();

    const notice = await screen.findByText('Aún no hay grupos cargados para Ingeniería Química.');
    expect(notice.getAttribute('role')).toBe('status');
  });

  it('says so when there is no update date', async () => {
    stubApi({ lastSuccessAt: null });
    renderHome();

    expect(await screen.findByText(/Todavía no hay una actualización de la oferta/)).toBeTruthy();
  });
});

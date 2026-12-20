import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import type { BlockingFilter, HourRange } from '@course-grid/shared';
import { NO_SETTINGS } from '../lib/schedule-settings-view';
import type { ScheduleSettings } from '../lib/schedule-settings-view';
import { OptionsPanel } from './OptionsPanel';
import type { OptionsPanelProps } from './OptionsPanel';

const SUBJECTS = [
  { subjectId: 's1', clave: 'AED-1026', materia: 'Estructura de Datos', creditos: 5 },
  { subjectId: 's2', clave: 'SCG-1009', materia: 'Gestión de Proyectos de Software', creditos: 5 },
];

function Harness({
  initial = NO_SETTINGS,
  onSettings = () => {},
  ...rest
}: Partial<OptionsPanelProps> & {
  initial?: ScheduleSettings;
  onSettings?: (settings: ScheduleSettings) => void;
}) {
  const [settings, setSettings] = useState(initial);
  const [hours, setHours] = useState<HourRange>({ desde: null, hasta: null });

  return (
    <OptionsPanel
      settings={settings}
      onSettingsChange={(next) => {
        setSettings(next);
        onSettings(next);
      }}
      hours={hours}
      onHoursChange={setHours}
      subjects={SUBJECTS}
      exclusions={[]}
      onIncludeProfessor={() => {}}
      total={12}
      totalWithoutFilters={48}
      blockingFilters={[]}
      notice={null}
      onDismissNotice={() => {}}
      {...rest}
    />
  );
}

function row(name: RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

function expanded(name: RegExp): string | null {
  return row(name).getAttribute('aria-expanded');
}

function highlighted(element: HTMLElement): boolean {
  return element.classList.contains('cg-panel__value--changed');
}

describe('OptionsPanel', () => {
  it('shows the count and every setting closed, with untouched values in grey', () => {
    render(<Harness />);

    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('12 de 48 opciones los cumplen');

    for (const name of [
      /^Ordenar/,
      /^Horas de clase/,
      /^Horas libres/,
      /^Horas apartadas/,
      /^Materias/,
      /^Profesores excluidos/,
      /^Empalme/,
    ]) {
      expect(expanded(name)).toBe('false');
    }

    expect(highlighted(within(row(/^Ordenar/)).getByText('Como se generaron'))).toBe(false);
    expect(screen.queryByRole('button', { name: 'Quitar mis ajustes' })).toBeNull();
  });

  it('opens one row at a time and highlights a changed value', async () => {
    const user = userEvent.setup();
    const onSettings = vi.fn();
    render(<Harness onSettings={onSettings} />);

    await user.click(row(/^Ordenar/));
    expect(expanded(/^Ordenar/)).toBe('true');
    await user.click(screen.getByRole('radio', { name: 'Sales más temprano' }));

    expect(onSettings).toHaveBeenLastCalledWith({ ...NO_SETTINGS, sort: 'EARLIEST_EXIT' });
    expect(highlighted(within(row(/^Ordenar/)).getByText('Sales más temprano'))).toBe(true);

    await user.click(row(/^Horas libres/));
    expect(expanded(/^Ordenar/)).toBe('false');
    expect(expanded(/^Horas libres/)).toBe('true');
  });

  it('limits the free hours with the stepper', async () => {
    const user = userEvent.setup();
    const onSettings = vi.fn();
    render(<Harness onSettings={onSettings} />);

    await user.click(row(/^Horas libres/));
    expect((screen.getByRole('button', { name: 'Una hora más' }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('radio', { name: 'Hasta' }));
    expect(onSettings).toHaveBeenLastCalledWith({ ...NO_SETTINGS, maxFreeMinutes: 360 });
    await user.click(screen.getByRole('button', { name: 'Una hora más' }));
    expect(onSettings).toHaveBeenLastCalledWith({ ...NO_SETTINGS, maxFreeMinutes: 420 });
    expect(row(/^Horas libres/).textContent).toContain('Hasta 7 h');

    await user.click(screen.getByRole('radio', { name: 'Ninguna, sin huecos' }));
    expect(onSettings).toHaveBeenLastCalledWith({ ...NO_SETTINGS, maxFreeMinutes: 0 });
  });

  it('adds, edits and explains a blocked time', async () => {
    const user = userEvent.setup();
    const onSettings = vi.fn();
    render(<Harness onSettings={onSettings} />);

    await user.click(row(/^Horas apartadas/));
    await user.click(screen.getByRole('button', { name: '+ Apartar un horario' }));
    expect(onSettings).toHaveBeenLastCalledWith({
      ...NO_SETTINGS,
      blockedTimes: [{ id: 1, desde: '14:00', hasta: '15:00', dias: [] }],
    });
    // No day picked yet: a plain note, not an error, and nothing is set aside.
    expect(screen.getByText('Elige los días.').className).toBe('cg-panel__hint');
    expect(screen.queryByText(/No lo tomamos en cuenta/)).toBeNull();
    expect(row(/^Horas apartadas/).textContent).toContain('Ninguna');

    await user.click(screen.getByRole('button', { name: 'Martes' }));
    expect(screen.getByRole('button', { name: 'Martes' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Elige los días.')).toBeNull();
    expect(row(/^Horas apartadas/).textContent).toContain('14:00 a 15:00');

    await user.selectOptions(screen.getByLabelText('Desde'), '16:00');
    expect(screen.getByText(/La hora de inicio tiene que ser antes que la de fin/)).toBeTruthy();
    expect(row(/^Horas apartadas/).textContent).toContain('Ninguna');

    await user.click(screen.getByRole('button', { name: 'Quitar el horario apartado 1' }));
    expect(onSettings).toHaveBeenLastCalledWith(NO_SETTINGS);
  });

  it('drops a subject for now, releases a pinned group and marks overlap', async () => {
    const user = userEvent.setup();
    const onSettings = vi.fn();
    render(
      <Harness
        onSettings={onSettings}
        initial={{
          ...NO_SETTINGS,
          pinned: [{ offeringId: 'o1', subjectId: 's1', materia: 'Estructura de Datos', seccion: '1' }],
        }}
      />,
    );

    expect(row(/^Materias/).textContent).toContain('1 fija');
    await user.click(row(/^Materias/));
    await user.click(screen.getByRole('button', { name: 'Soltar el grupo 1 de Estructura de Datos' }));
    expect(onSettings).toHaveBeenLastCalledWith(NO_SETTINGS);

    await user.click(
      screen.getByRole('button', { name: 'Quitar por ahora Gestión de Proyectos de Software' }),
    );
    expect(onSettings).toHaveBeenLastCalledWith({ ...NO_SETTINGS, droppedSubjectIds: ['s2'] });
    expect(screen.getByText('Quitada por ahora')).toBeTruthy();
    const back = screen.getByRole('button', { name: 'Incluir Gestión de Proyectos de Software' });
    expect(back.closest('.cg-chip')?.className).toContain('is-dropped');

    await user.click(row(/^Empalme/));
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Estructura de Datos' });
    expect(box.checked).toBe(false);
    await user.click(box);
    expect(onSettings).toHaveBeenLastCalledWith({
      ...NO_SETTINGS,
      droppedSubjectIds: ['s2'],
      overlapSubjectIds: ['s1'],
    });
    expect(row(/^Empalme/).textContent).toContain('1 materia');

    await user.click(screen.getByRole('button', { name: 'Quitar mis ajustes' }));
    expect(onSettings).toHaveBeenLastCalledWith(NO_SETTINGS);
  });

  it('includes an excluded professor again', async () => {
    const user = userEvent.setup();
    const onInclude = vi.fn();
    const professor = { professorId: 'p1', nombre: 'TREVIÑO JORGE LUIS' };
    render(
      <Harness
        exclusions={[{ subjectId: 's1', profesores: [professor] }]}
        onIncludeProfessor={onInclude}
      />,
    );

    expect(row(/^Profesores excluidos/).textContent).toContain('1');
    await user.click(row(/^Profesores excluidos/));
    await user.click(
      screen.getByRole('button', { name: 'Volver a incluir a Treviño Jorge Luis en Estructura de Datos' }),
    );
    expect(onInclude).toHaveBeenCalledWith('s1', professor);
  });

  it('marks the rows that leave zero options and shows the notice', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const filters: BlockingFilter[] = [
      { kind: 'HOURS_TO', index: null, offeringId: null, totalWithout: 9 },
    ];
    render(
      <Harness
        total={0}
        blockingFilters={filters}
        notice="Soltamos el grupo 3 de Redes: ya no está en la oferta."
        onDismissNotice={onDismiss}
      />,
    );

    expect(screen.getByRole('status').textContent).toContain('0 de 48');
    expect(row(/^Horas de clase/).textContent).toContain('Deja 0 opciones');
    expect(screen.getByText(/Soltamos el grupo 3 de Redes/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

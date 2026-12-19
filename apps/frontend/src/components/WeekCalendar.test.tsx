import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CourseSession } from '@course-grid/shared';
import { WeekCalendar } from './WeekCalendar';
import type { ViewSection } from '../lib/schedule-view';

function session(dia: string, horaInicio: string, horaFin: string, salon: string) {
  return { dia, horaInicio, horaFin, salon } as CourseSession;
}

const sections: ViewSection[] = [
  {
    offeringId: 'off-calc',
    subjectId: 'sub-calc',
    clave: 'MAT101',
    materia: 'Cálculo diferencial',
    seccion: 'B',
    profesor: 'Carla Ruiz',
    horarios: [
      session('Lunes', '07:00', '08:00', 'A-12'),
      session('Martes', '07:00', '08:00', 'A-12'),
      session('Miércoles', '07:00', '08:00', 'A-12'),
    ],
  },
  {
    offeringId: 'off-fis',
    subjectId: 'sub-fis',
    clave: 'FIS201',
    materia: 'Física',
    seccion: 'A',
    profesor: 'Ana Pérez',
    horarios: [session('Lunes', '09:00', '10:00', 'L-3')],
  },
];

const colors = { 'sub-calc': 1, 'sub-fis': 2 };

describe('WeekCalendar', () => {
  it('shows a column per weekday and no Saturday without Saturday classes', () => {
    render(<WeekCalendar sections={sections} colors={colors} />);

    for (const day of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) {
      expect(screen.getByText(day)).toBeTruthy();
    }
    expect(screen.queryByText('Sábado')).toBeNull();
  });

  it('draws one labelled bar per run of consecutive days', () => {
    render(<WeekCalendar sections={sections} colors={colors} />);

    const calc = screen.getByRole('button', {
      name: 'Cálculo diferencial, grupo B, Lunes a miércoles, 07:00 a 08:00, salón A-12',
    });

    expect(within(calc).getByText('Cálculo diferencial')).toBeTruthy();
    expect(within(calc).getByText('A-12, lunes a miércoles')).toBeTruthy();
    expect(calc.className).toContain('cg-hl-1');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('labels the gaps between classes as free time', () => {
    render(<WeekCalendar sections={sections} colors={colors} />);

    expect(screen.getAllByText('Hora libre')).toHaveLength(1);
  });

  it('draws the same free hour on consecutive days as one band', () => {
    const week = ['Lunes', 'Martes', 'Miércoles', 'Jueves'];
    const twoBlocks: ViewSection[] = [
      { ...sections[0], horarios: week.map((dia) => session(dia, '07:00', '08:00', 'A-12')) },
      { ...sections[1], horarios: week.map((dia) => session(dia, '09:00', '10:00', 'L-3')) },
    ];

    render(<WeekCalendar sections={twoBlocks} colors={colors} />);

    const [band] = screen.getAllByText('Hora libre');
    expect(screen.getAllByText('Hora libre')).toHaveLength(1);
    expect((band.parentElement as HTMLElement).style.gridColumn).toBe('2 / 6');
  });

  it('includes the exit time on the hour axis', () => {
    render(<WeekCalendar sections={sections} colors={colors} />);

    expect(screen.getByText('7:00')).toBeTruthy();
    expect(screen.getByText('10:00')).toBeTruthy();
  });

  it('reports the subject on hover, focus and touch', () => {
    const onSubjectFocus = vi.fn();
    render(
      <WeekCalendar
        sections={sections}
        colors={colors}
        onSubjectFocus={onSubjectFocus}
      />,
    );
    const fis = screen.getByRole('button', { name: /^Física/ });

    fireEvent.mouseEnter(fis);
    expect(onSubjectFocus).toHaveBeenLastCalledWith('sub-fis');
    fireEvent.mouseLeave(fis);
    expect(onSubjectFocus).toHaveBeenLastCalledWith(null);
    fireEvent.focus(fis);
    expect(onSubjectFocus).toHaveBeenLastCalledWith('sub-fis');
    fireEvent.click(fis);
    expect(onSubjectFocus).toHaveBeenLastCalledWith('sub-fis');
  });

  it('marks the highlighted subject', () => {
    render(
      <WeekCalendar
        sections={sections}
        colors={colors}
        highlightedSubjectId="sub-fis"
      />,
    );

    expect(
      screen.getByRole('button', { name: /^Física/ }).className,
    ).toContain('is-highlighted');
    expect(
      screen.getByRole('button', { name: /^Cálculo/ }).className,
    ).toContain('is-dimmed');
  });

  it('renders a compact, non-interactive mini calendar with day initials', () => {
    render(
      <WeekCalendar
        sections={sections}
        colors={colors}
        variant="mini"
        label="Vista previa"
      />,
    );

    expect(screen.getByRole('img', { name: 'Vista previa' })).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByText('Hora libre')).toBeNull();
  });

  it('shows one day at a time with a day picker in single-day mode', () => {
    render(<WeekCalendar sections={sections} colors={colors} singleDay />);

    const picker = screen.getByRole('group', { name: 'Día' });
    expect(within(picker).getByRole('button', { name: 'Lunes' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('button', { name: /salón/ })).toHaveLength(2);

    fireEvent.click(within(picker).getByRole('button', { name: 'Martes' }));

    expect(screen.getAllByRole('button', { name: /salón/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Cálculo/ })).toBeTruthy();
  });
});

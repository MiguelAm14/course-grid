import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CourseSession, ScheduleOverlap } from '@course-grid/shared';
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
  describe('swiping in single-day mode', () => {
    /**
     * A one-finger gesture over the calendar grid, from (200, 300) by (dx, dy).
     * The grid is looked up each time: it is mounted again for every new day.
     */
    function swipe(container: Element, dx: number, dy = 0) {
      const grid = container.querySelector('.cg-calendar__grid')!;
      fireEvent.touchStart(grid, { touches: [{ clientX: 200, clientY: 300 }] });
      fireEvent.touchEnd(grid, { changedTouches: [{ clientX: 200 + dx, clientY: 300 + dy }] });
    }

    function shownDay() {
      const picker = screen.getByRole('group', { name: 'Día' });
      return within(picker)
        .getAllByRole('button')
        .find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent;
    }

    function renderSingle() {
      return render(<WeekCalendar sections={sections} colors={colors} singleDay />).container;
    }

    it('shows the next day on a swipe to the left and the previous one to the right', () => {
      const calendar = renderSingle();
      expect(shownDay()).toBe('Lunes');

      swipe(calendar, -80);
      expect(shownDay()).toBe('Martes');
      expect(screen.getAllByRole('button', { name: /salón/ })).toHaveLength(1);

      swipe(calendar, 80);
      expect(shownDay()).toBe('Lunes');
    });

    it('stays on the first and the last day', () => {
      const calendar = renderSingle();

      swipe(calendar, 80);
      expect(shownDay()).toBe('Lunes');

      fireEvent.click(screen.getByRole('button', { name: 'Viernes' }));
      swipe(calendar, -80);
      expect(shownDay()).toBe('Viernes');
    });

    it('ignores short and mostly vertical gestures', () => {
      const calendar = renderSingle();

      swipe(calendar, -20);
      expect(shownDay()).toBe('Lunes');

      swipe(calendar, -80, 120);
      expect(shownDay()).toBe('Lunes');
    });

    it('does not switch days in the full week view', () => {
      const { container } = render(<WeekCalendar sections={sections} colors={colors} />);

      swipe(container, -80);

      expect(screen.queryByRole('group', { name: 'Día' })).toBeNull();
      expect(screen.getAllByRole('button', { name: /salón/ })).toHaveLength(2);
    });
  });

  it('draws the blocked times instead of the free time they take', () => {
    const { container } = render(
      <WeekCalendar
        sections={sections}
        colors={colors}
        blockedTimes={[{ desde: '08:00', hasta: '09:00', dias: ['Lunes'] }]}
      />,
    );

    const blocked = container.querySelectorAll('.cg-calendar__blocked');
    expect(blocked).toHaveLength(1);
    expect(blocked[0].textContent).toBe('Apartado, 8:00 a 9:00');
    expect(screen.queryByText('Hora libre')).toBeNull();
  });

  describe('with an overlap', () => {
    const fridays: ViewSection[] = [
      {
        offeringId: 'off-gps',
        subjectId: 'sub-gps',
        clave: 'SCD1',
        materia: 'Gestión',
        seccion: 'A',
        profesor: 'Ana',
        horarios: [session('Viernes', '12:00', '14:00', 'B-1')],
      },
      {
        offeringId: 'off-so',
        subjectId: 'sub-so',
        clave: 'SCD2',
        materia: 'Sistemas',
        seccion: 'A',
        profesor: 'Luis',
        horarios: [session('Viernes', '13:00', '14:00', 'B-2')],
      },
    ];
    const overlaps: ScheduleOverlap[] = [
      {
        subjectId: 'sub-gps',
        materia: 'Gestión',
        otherSubjectId: 'sub-so',
        dia: 'Viernes',
        horaInicio: '13:00',
        horaFin: '14:00',
        minutos: 60,
      },
    ];

    it('puts both classes side by side and hatches the lost hour', () => {
      const { container } = render(
        <WeekCalendar sections={fridays} colors={{ 'sub-gps': 1, 'sub-so': 2 }} overlaps={overlaps} />,
      );

      const gestion = screen.getByRole('button', { name: /^Gestión, grupo A/ });
      const sistemas = screen.getByRole('button', { name: /^Sistemas, grupo A/ });
      expect(gestion.className).toContain('cg-calendar__bar--left');
      expect(sistemas.className).toContain('cg-calendar__bar--right');
      expect(gestion.getAttribute('aria-label')).toContain('pierde 1 h por empalme de 13:00 a 14:00');
      expect(sistemas.getAttribute('aria-label')).not.toContain('pierde');
      expect(gestion.textContent).toBe('SCD1B-1');

      const lost = container.querySelectorAll('.cg-calendar__lost');
      expect(lost).toHaveLength(1);
      expect(lost[0].getAttribute('aria-hidden')).toBe('true');
      expect(lost[0].textContent).toBe('Empalme');
    });

    it('draws full-width bars without overlaps', () => {
      const { container } = render(
        <WeekCalendar sections={fridays} colors={{ 'sub-gps': 1, 'sub-so': 2 }} />,
      );

      expect(container.querySelector('.cg-calendar__bar--left')).toBeNull();
      expect(container.querySelector('.cg-calendar__lost')).toBeNull();
    });
  });
});

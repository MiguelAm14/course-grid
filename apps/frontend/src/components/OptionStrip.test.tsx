import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScheduleCombination } from '@course-grid/shared';
import { OptionStrip, VIRTUALIZE_ABOVE } from './OptionStrip';

function combo(id: string, end: string, extra?: [string, string]): ScheduleCombination {
  const horarios = [{ dia: 'Lunes', horaInicio: '07:00', horaFin: end, salon: 'A' }];
  if (extra) horarios.push({ dia: 'Lunes', horaInicio: extra[0], horaFin: extra[1], salon: 'A' });
  return {
    id,
    sections: [
      {
        offeringId: `o-${id}`,
        subjectId: 's1',
        clave: 'M1',
        materia: 'Materia',
        seccion: 'A',
        profesor: 'Ana',
        horarios,
      },
    ],
  } as ScheduleCombination;
}

const combinations = [combo('a', '08:00', ['09:00', '10:00']), combo('b', '14:00')];

describe('OptionStrip', () => {
  it('labels each option by exit time and free hours', () => {
    render(
      <OptionStrip
        combinations={combinations}
        currentIndex={0}
        savedSignatures={new Set()}
        colors={{ s1: 0 }}
        onSelect={() => {}}
      />,
    );

    expect(screen.getByRole('button', { name: /Opción 1.*10:00.*1 h libre/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Opción 2.*14:00.*sin huecos/ })).toBeTruthy();
  });

  it('marks the current option and the saved ones', () => {
    render(
      <OptionStrip
        combinations={combinations}
        currentIndex={1}
        savedSignatures={new Set(['o-b'])}
        colors={{ s1: 0 }}
        onSelect={() => {}}
      />,
    );

    const current = screen.getByRole('button', { name: /Opción 2/ });
    expect(current.getAttribute('aria-current')).toBe('true');
    expect(current.textContent).toContain('Guardado');
    expect(screen.getByRole('button', { name: /Opción 1/ }).getAttribute('aria-current')).toBeNull();
  });

  it('selects an option on click', () => {
    const onSelect = vi.fn();
    render(
      <OptionStrip
        combinations={combinations}
        currentIndex={0}
        savedSignatures={new Set()}
        colors={{ s1: 0 }}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Opción 2/ }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });
  it('marks the options with an overlap', () => {
    const overlapping = {
      ...combo('c', '09:00'),
      overlaps: [
        {
          subjectId: 's1',
          materia: 'Materia',
          otherSubjectId: 's2',
          dia: 'Lunes',
          horaInicio: '08:00',
          horaFin: '09:00',
          minutos: 60,
        },
      ],
    } as ScheduleCombination;
    render(
      <OptionStrip
        combinations={[combinations[0], overlapping]}
        currentIndex={0}
        savedSignatures={new Set()}
        colors={{ s1: 0 }}
        onSelect={() => {}}
      />,
    );

    const marked = screen.getByRole('button', { name: /Opción 2.*con empalme/ });
    expect(marked.textContent).toContain('Empalme');
    expect(screen.getByRole('button', { name: /Opción 1/ }).textContent).not.toContain('Empalme');
  });

  it('brings the current option back into view when a new list arrives', () => {
    const scrolled: string[] = [];
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.getAttribute('aria-label') ?? '');
    };

    try {
      const props = { currentIndex: 0, savedSignatures: new Set<string>(), colors: { s1: 0 }, onSelect: () => {} };
      const { rerender } = render(<OptionStrip {...props} combinations={combinations} />);
      scrolled.length = 0;

      // Another sort: same index, thumbnails in a new order.
      rerender(<OptionStrip {...props} combinations={[combinations[1], combinations[0]]} />);
      expect(scrolled).toHaveLength(1);
      expect(scrolled[0]).toMatch(/^Opción 1, sales a las 14:00/);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  describe('with a very long list', () => {
    const many = Array.from({ length: 600 }, (_, index) => combo(`m${index}`, '14:00'));
    const renderMany = (currentIndex: number) =>
      render(
        <OptionStrip
          combinations={many}
          currentIndex={currentIndex}
          savedSignatures={new Set()}
          colors={{ s1: 0 }}
          onSelect={() => {}}
        />,
      );

    it('renders only the options near the current one', () => {
      renderMany(0);

      const rendered = screen.getAllByRole('button', { name: /^Opción \d+, sales/ });
      expect(rendered.length).toBeLessThan(80);
      expect(screen.getByRole('button', { name: /^Opción 1, sales/ })).toBeTruthy();
    });

    it('keeps the current option rendered wherever it is', () => {
      renderMany(480);

      expect(screen.getByRole('button', { name: /^Opción 481, sales/ })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Opción 1, sales/ })).toBeNull();
      expect(screen.getAllByRole('button', { name: /^Opción \d+, sales/ }).length).toBeLessThan(80);
    });

    it('does not trim lists up to the threshold', () => {
      render(
        <OptionStrip
          combinations={many.slice(0, VIRTUALIZE_ABOVE)}
          currentIndex={0}
          savedSignatures={new Set()}
          colors={{ s1: 0 }}
          onSelect={() => {}}
        />,
      );

      expect(screen.getAllByRole('button', { name: /^Opción \d+, sales/ })).toHaveLength(VIRTUALIZE_ABOVE);
    });
  });
});

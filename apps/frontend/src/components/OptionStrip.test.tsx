import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScheduleCombination } from '@course-grid/shared';
import { OptionStrip } from './OptionStrip';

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
});

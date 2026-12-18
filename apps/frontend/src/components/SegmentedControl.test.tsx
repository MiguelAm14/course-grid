import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

type Filter = 'all' | 'pending' | 'approved';

function Harness() {
  const [value, setValue] = useState<Filter>('all');
  return (
    <SegmentedControl<Filter>
      label="Filtrar materias"
      value={value}
      onChange={setValue}
      options={[
        { value: 'all', label: 'Todas', count: 50 },
        { value: 'pending', label: 'Pendientes', count: 30 },
        { value: 'approved', label: 'Aprobadas', count: 20 },
      ]}
    />
  );
}

describe('SegmentedControl', () => {
  it('exposes a radio group with the checked option', () => {
    render(<Harness />);

    expect(screen.getByRole('radiogroup', { name: 'Filtrar materias' })).toBeTruthy();
    const todas = screen.getByRole('radio', { name: 'Todas 50' });
    expect(todas.getAttribute('aria-checked')).toBe('true');
    expect(todas.getAttribute('tabindex')).toBe('0');
    expect(
      screen.getByRole('radio', { name: 'Pendientes 30' }).getAttribute('tabindex'),
    ).toBe('-1');
  });

  it('selects on click', () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole('radio', { name: 'Aprobadas 20' }));

    expect(
      screen.getByRole('radio', { name: 'Aprobadas 20' }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('moves the selection with the arrow keys, wrapping around', () => {
    render(<Harness />);

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Todas 50' }), {
      key: 'ArrowRight',
    });
    expect(
      screen.getByRole('radio', { name: 'Pendientes 30' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(document.activeElement?.textContent).toBe('Pendientes 30');

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Pendientes 30' }), {
      key: 'ArrowLeft',
    });
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Todas 50' }), {
      key: 'ArrowLeft',
    });
    expect(
      screen.getByRole('radio', { name: 'Aprobadas 20' }).getAttribute('aria-checked'),
    ).toBe('true');
  });
});

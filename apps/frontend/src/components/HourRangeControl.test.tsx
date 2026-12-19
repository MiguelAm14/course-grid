import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import type { HourRange } from '@course-grid/shared';
import { describe, expect, it, vi } from 'vitest';
import { HourRangeControl } from './HourRangeControl';

function Harness({ onChange, presets = true }: { onChange: (next: HourRange) => void; presets?: boolean }) {
  const [value, setValue] = useState<HourRange>({ desde: null, hasta: null });

  return (
    <HourRangeControl
      value={value}
      presets={presets}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

function select(name: string): HTMLSelectElement {
  return screen.getByLabelText(name);
}

describe('HourRangeControl', () => {
  it('labels both selectors and starts without limits', () => {
    render(<Harness onChange={vi.fn()} />);

    expect(select('Entro después de').value).toBe('');
    expect(select('Salgo antes de').value).toBe('');
    expect(within(select('Entro después de')).getByRole('option', { name: '7:30' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Todo el día' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('sends each valid change', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.change(select('Salgo antes de'), { target: { value: '14:30' } });
    expect(onChange).toHaveBeenLastCalledWith({ desde: null, hasta: '14:30' });

    fireEvent.change(select('Entro después de'), { target: { value: '07:00' } });
    expect(onChange).toHaveBeenLastCalledWith({ desde: '07:00', hasta: '14:30' });

    fireEvent.change(select('Entro después de'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ desde: null, hasta: '14:30' });
  });

  it('fills the selectors from a shortcut and marks it pressed', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Mañana' }));
    expect(onChange).toHaveBeenLastCalledWith({ desde: null, hasta: '15:00' });
    expect(select('Salgo antes de').value).toBe('15:00');
    expect(screen.getByRole('button', { name: 'Mañana' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Tarde' }));
    expect(onChange).toHaveBeenLastCalledWith({ desde: '12:00', hasta: null });
  });

  it('explains an entry that is not before the exit and does not send it', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.change(select('Salgo antes de'), { target: { value: '15:00' } });
    onChange.mockClear();
    fireEvent.change(select('Entro después de'), { target: { value: '16:00' } });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain(
      'La hora de entrada tiene que ser antes que la de salida',
    );
    expect(select('Entro después de').getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(select('Entro después de'), { target: { value: '08:00' } });
    expect(onChange).toHaveBeenLastCalledWith({ desde: '08:00', hasta: '15:00' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('hides the shortcuts when asked', () => {
    render(<Harness onChange={vi.fn()} presets={false} />);

    expect(screen.queryByRole('group', { name: 'Atajos de horas' })).toBeNull();
  });
});

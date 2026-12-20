import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingLine } from './LoadingLine';

describe('LoadingLine', () => {
  it('announces what loads and hides the strokes from screen readers', () => {
    const { container } = render(<LoadingLine label="Cargando tu avance…" />);

    expect(screen.getByRole('status').textContent).toBe('Cargando tu avance…');
    const row = container.querySelector('.cg-loading-line__row') as HTMLElement;
    expect(row.getAttribute('aria-hidden')).toBe('true');
    expect(row.querySelectorAll('.cg-loading-line__stroke')).toHaveLength(5);
  });
});

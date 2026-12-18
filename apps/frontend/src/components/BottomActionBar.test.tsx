import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BottomActionBar } from './BottomActionBar';

describe('BottomActionBar', () => {
  it('renders the main action and a hidden spacer for narrow screens', () => {
    const { container } = render(
      <BottomActionBar>
        <button type="button">Ver horarios</button>
      </BottomActionBar>,
    );

    expect(screen.getByRole('button', { name: 'Ver horarios' })).toBeTruthy();
    const spacer = container.querySelector('.cg-bottom-bar__spacer');
    expect(spacer?.getAttribute('aria-hidden')).toBe('true');
  });
});

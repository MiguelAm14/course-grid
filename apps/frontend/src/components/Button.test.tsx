import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('defaults to a secondary (outline) button of type button', () => {
    render(<Button>Editar selección</Button>);

    const button = screen.getByRole('button', { name: 'Editar selección' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toContain('cg-button--secondary');
  });

  it('uses the solid ink style for the next step', () => {
    render(<Button variant="primary">Ver horarios</Button>);

    expect(
      screen.getByRole('button', { name: 'Ver horarios' }).className,
    ).toContain('cg-button--primary');
  });

  it('shows the bookmark in the saved state and keeps the pressed state', () => {
    const onClick = vi.fn();
    render(
      <Button variant="saved" aria-pressed onClick={onClick}>
        Guardado
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Guardado' });
    expect(button.className).toContain('cg-button--saved');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

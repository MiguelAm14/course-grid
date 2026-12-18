import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SaveStatus } from './SaveStatus';

describe('SaveStatus', () => {
  it('announces each state in a status region', () => {
    const { rerender } = render(<SaveStatus status="idle" />);
    expect(screen.getByRole('status').textContent).toBe('');

    rerender(<SaveStatus status="saving" />);
    expect(screen.getByRole('status').textContent).toBe('Guardando…');

    rerender(<SaveStatus status="saved" />);
    expect(screen.getByRole('status').textContent).toBe('Cambios guardados');
  });

  it('explains what failed', () => {
    render(
      <SaveStatus
        status="error"
        errorMessage="No se guardó el turno. Inténtalo de nuevo."
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(
      'No se guardó el turno. Inténtalo de nuevo.',
    );
  });

  it('has a default error message', () => {
    render(<SaveStatus status="error" />);

    expect(screen.getByRole('status').textContent).toContain(
      'No se guardaron los cambios',
    );
  });
});

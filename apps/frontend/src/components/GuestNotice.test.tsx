import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GuestNotice } from './GuestNotice';

describe('GuestNotice', () => {
  it('invites the guest to sign in with Google without mentioning deadlines', () => {
    const { container } = render(<GuestNotice onClose={vi.fn()} />);

    expect(
      screen.getByText(/Estás usando Course Grid como invitado\./),
    ).toBeTruthy();
    expect(container.textContent).toContain(
      'Entra con Google para guardar lo que llevas en tu cuenta y verlo desde cualquier dispositivo.',
    );
    expect(container.textContent).not.toMatch(/15 días|perder/i);
    expect(
      screen.getByRole('link', { name: 'Entrar con Google' }).getAttribute('href'),
    ).toBe('http://localhost:3000/api/auth/google');
  });

  it('can be closed', () => {
    const onClose = vi.fn();
    render(<GuestNotice onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(onClose).toHaveBeenCalled();
  });
});

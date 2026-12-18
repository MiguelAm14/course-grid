import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from './ToastProvider';
import { useToast } from './toast-context';
import type { ToastOptions } from './toast-context';

function Trigger({ options }: { options: ToastOptions }) {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast(options)}>
      Mostrar
    </button>
  );
}

function renderWith(options: ToastOptions) {
  render(
    <ToastProvider>
      <Trigger options={options} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));
}

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces the message in a polite live region', () => {
    renderWith({ message: 'Horario guardado' });

    const region = screen.getByRole('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toContain('Horario guardado');
  });

  it('stays visible for at least five seconds, then expires', () => {
    const onExpire = vi.fn();
    renderWith({ message: 'Horario eliminado', onExpire });

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Horario eliminado')).toBeTruthy();
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText('Horario eliminado')).toBeNull();
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('runs undo and skips the commit when «Deshacer» is used', () => {
    const undo = vi.fn();
    const onExpire = vi.fn();
    renderWith({ message: 'Horario eliminado', undo, onExpire });

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    act(() => {
      vi.advanceTimersByTime(10000);
    });

    expect(undo).toHaveBeenCalledTimes(1);
    expect(onExpire).not.toHaveBeenCalled();
    expect(screen.queryByText('Horario eliminado')).toBeNull();
  });

  it('runs the extra action and commits the pending change', () => {
    const onClick = vi.fn();
    const onExpire = vi.fn();
    renderWith({
      message: 'Horario guardado',
      action: { label: 'Ver en Guardados', onClick },
      onExpire,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ver en Guardados' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('commits the previous toast when a new one replaces it', () => {
    const first = vi.fn();
    render(
      <ToastProvider>
        <Trigger options={{ message: 'Primero', onExpire: first }} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));

    expect(first).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Primero')).toHaveLength(1);
  });

  it('commits pending changes when the page is hidden', () => {
    const onExpire = vi.fn();
    renderWith({ message: 'Horario eliminado', onExpire });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('can be closed, which also commits', () => {
    const onExpire = vi.fn();
    renderWith({ message: 'Horario eliminado', onExpire });

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));

    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Horario eliminado')).toBeNull();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BottomSheet } from './BottomSheet';

function Harness() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Cambiar
      </button>
      {open && (
        <BottomSheet
          labelledBy="titulo"
          onClose={() => setOpen(false)}
          footer={<button type="button">Ver las 3 opciones</button>}
        >
          <h2 id="titulo">Ajustes</h2>
          <button type="button">Cerrar ajustes</button>
        </BottomSheet>
      )}
    </>
  );
}

describe('BottomSheet', () => {
  it('is a modal dialog that keeps the focus inside', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Cambiar' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const close = screen.getByRole('button', { name: 'Cerrar ajustes' });
    const footer = screen.getByRole('button', { name: 'Ver las 3 opciones' });
    expect(document.activeElement).toBe(close);
    expect(document.body.style.overflow).toBe('hidden');

    footer.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(footer);
  });

  it('closes with Escape and returns the focus to its opener', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Cambiar' });
    opener.focus();
    fireEvent.click(opener);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe('');
  });
});

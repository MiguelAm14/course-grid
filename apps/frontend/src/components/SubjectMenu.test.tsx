import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SubjectMenu } from './SubjectMenu';
import type { SubjectMenuProps } from './SubjectMenu';

function setup(overrides: Partial<SubjectMenuProps> = {}) {
  const props: SubjectMenuProps = {
    materia: 'Redes',
    seccion: '3',
    profesor: 'ORTIZ DANIEL',
    pinned: false,
    overlap: false,
    onPin: vi.fn(),
    onUnpin: vi.fn(),
    onExclude: vi.fn(),
    onDrop: vi.fn(),
    onToggleOverlap: vi.fn(),
    ...overrides,
  };
  render(<SubjectMenu {...props} />);
  return props;
}

function trigger(): HTMLElement {
  return screen.getByRole('button', { name: 'Acciones para Redes' });
}

describe('SubjectMenu', () => {
  it('opens on the first action and moves with the arrow keys', () => {
    setup();
    fireEvent.click(trigger());

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    const items = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    expect(items).toHaveLength(4);
    expect(items[0].textContent).toMatch(/^Fijar el grupo 3/);
    expect(items[1].textContent).toMatch(/^Excluir a Ortiz Daniel/);
    expect(items[2].textContent).toMatch(/^Quitar por ahora/);
    expect(items[3].textContent).toMatch(/^Permitir empalme en la hora extra/);
    expect(document.activeElement).toBe(items[0]);

    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[3]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items[3]);
  });

  it('closes with Escape and gives the focus back', () => {
    setup();
    fireEvent.click(trigger());
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('runs each action and leaves overlap unchecked until chosen', () => {
    const props = setup();
    fireEvent.click(trigger());
    const overlap = screen.getByRole('menuitemcheckbox', { name: /Permitir empalme/ });
    expect(overlap.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(overlap);
    expect(props.onToggleOverlap).toHaveBeenCalledWith(true);

    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('menuitem', { name: /^Fijar el grupo 3/ }));
    expect(props.onPin).toHaveBeenCalled();

    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('menuitem', { name: /^Quitar por ahora/ }));
    expect(props.onDrop).toHaveBeenCalled();
  });

  it('offers to release a pinned group and hides exclusion when it cannot be done', () => {
    const props = setup({ pinned: true, onExclude: undefined });
    fireEvent.click(trigger());

    expect(screen.queryByRole('menuitem', { name: /^Excluir/ })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: /^Soltar el grupo 3/ }));
    expect(props.onUnpin).toHaveBeenCalled();
  });
});

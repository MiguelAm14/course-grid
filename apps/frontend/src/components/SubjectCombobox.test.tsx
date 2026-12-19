import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SubjectSearchResult } from '@course-grid/shared';
import { SubjectCombobox } from './SubjectCombobox';

function subject(id: string, clave: string, materia: string, profes = 2): SubjectSearchResult {
  return {
    subjectId: id,
    clave,
    materia,
    creditos: 4,
    profesores: Array.from({ length: profes }, (_, i) => ({
      professorId: `${id}-p${i}`,
      nombre: `Profe ${i}`,
    })),
  };
}

const catalog = [
  subject('s1', 'MAT101', 'Cálculo diferencial'),
  subject('s2', 'MAT102', 'Cálculo integral'),
  subject('s3', 'FIS101', 'Física', 1),
];

function setup(props: Partial<Parameters<typeof SubjectCombobox>[0]> = {}) {
  const onAdd = vi.fn();
  render(
    <SubjectCombobox
      catalog={catalog}
      approvedIds={new Set()}
      selectedIds={new Set()}
      onAdd={onAdd}
      {...props}
    />,
  );
  return { onAdd, input: screen.getByRole('combobox') };
}

describe('SubjectCombobox', () => {
  it('is a combobox wired to a closed listbox', () => {
    const { input } = setup();

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('updates the results while typing, with no search button', () => {
    const { input } = setup();

    fireEvent.change(input, { target: { value: 'calculo' } });

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /buscar/i })).toBeNull();

    fireEvent.change(input, { target: { value: 'calculo i' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.change(input, { target: { value: 'fisica' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('shows key, name and professors in each option, without credits or nested buttons', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'fisica' } });

    const option = screen.getByRole('option');
    expect(option.textContent).toContain('FIS101');
    expect(option.textContent).toContain('Física');
    expect(option.textContent).not.toContain('créditos');
    expect(option.textContent).toContain('1 profesor');
    expect(option.querySelector('button')).toBeNull();
  });

  it('moves the highlight with the arrows and adds with Enter', () => {
    const { input, onAdd } = setup();
    fireEvent.change(input, { target: { value: 'calculo' } });

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const first = screen.getAllByRole('option')[0];
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const second = screen.getAllByRole('option')[1];
    expect(input.getAttribute('aria-activedescendant')).toBe(second.id);

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 's1' }));
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('adds with a click on an option', () => {
    const { input, onAdd } = setup();
    fireEvent.change(input, { target: { value: 'fisica' } });

    fireEvent.click(screen.getByRole('option'));

    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 's3' }));
  });

  it('closes with Escape', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'calculo' } });

    fireEvent.keyDown(input, { key: 'Escape' });

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('marks subjects already selected and does not add them', () => {
    const { input, onAdd } = setup({ selectedIds: new Set(['s1']) });
    fireEvent.change(input, { target: { value: 'calculo' } });

    const option = screen.getAllByRole('option')[0];
    expect(option.getAttribute('aria-disabled')).toBe('true');
    expect(option.textContent).toContain('En tu selección');

    fireEvent.click(option);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('announces how many approved subjects are hidden', () => {
    const { input } = setup({ approvedIds: new Set(['s1']) });
    fireEvent.change(input, { target: { value: 'calculo' } });

    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toContain('1 aprobada oculta');
  });

  it('says when nothing matches', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'zzz' } });

    expect(screen.getByRole('status').textContent).toContain('Sin resultados');
    expect(screen.queryByRole('option')).toBeNull();
  });
});

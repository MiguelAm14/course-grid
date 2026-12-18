import { afterEach, describe, expect, it } from 'vitest';
import {
  PALETTE_SIZE,
  assignColors,
  emptyStoredColors,
  loadStoredColors,
  saveStoredColors,
} from './subject-colors';
import type { ColorSubject, StoredColors } from './subject-colors';

function subjects(...claves: string[]): ColorSubject[] {
  return claves.map((clave) => ({ subjectId: `id-${clave}`, clave }));
}

describe('assignColors', () => {
  it('gives distinct colours to up to nine subjects, in key order', () => {
    const { colors } = assignColors(
      subjects('C', 'A', 'B'),
      emptyStoredColors(),
    );

    expect(colors).toEqual({ 'id-A': 0, 'id-B': 1, 'id-C': 2 });
  });

  it('keeps a stored colour when no other subject in the set uses it', () => {
    const first = assignColors(subjects('A', 'B', 'C'), emptyStoredColors());
    const { colors } = assignColors(subjects('B', 'C'), first.stored);

    expect(colors).toEqual({ 'id-B': 1, 'id-C': 2 });
  });

  it('does not change other colours when a subject is added or removed', () => {
    const first = assignColors(subjects('B', 'C', 'D'), emptyStoredColors());
    const removed = assignColors(subjects('B', 'D'), first.stored);
    const added = assignColors(subjects('A', 'B', 'D'), removed.stored);

    expect(removed.colors['id-D']).toBe(first.colors['id-D']);
    expect(added.colors['id-B']).toBe(first.colors['id-B']);
    expect(added.colors['id-D']).toBe(first.colors['id-D']);
    expect(added.colors['id-A']).toBe(1);
  });

  it('lets the most recently shown subject keep a colour when two collide', () => {
    const first = assignColors(subjects('A'), emptyStoredColors());
    const second = assignColors(subjects('B'), first.stored);
    // A and B both stored colour 0; B was shown more recently.
    const { colors } = assignColors(subjects('A', 'B'), second.stored);

    expect(colors['id-B']).toBe(0);
    expect(colors['id-A']).toBe(1);
  });

  it('never repeats a colour within nine subjects', () => {
    const { colors } = assignColors(
      subjects('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'),
      emptyStoredColors(),
    );

    expect(new Set(Object.values(colors)).size).toBe(PALETTE_SIZE);
  });

  it('repeats colours in order beyond nine subjects', () => {
    const { colors } = assignColors(
      subjects('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'),
      emptyStoredColors(),
    );

    expect(colors['id-J']).toBe(0);
    expect(colors['id-K']).toBe(1);
  });
});

describe('stored colours', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('round-trips through localStorage', () => {
    const { stored } = assignColors(subjects('A'), emptyStoredColors());
    saveStoredColors(stored);

    expect(loadStoredColors()).toEqual(stored);
  });

  it('falls back to an empty map when the stored value is corrupt', () => {
    window.localStorage.setItem('cg-subject-colors', '{not json');

    expect(loadStoredColors()).toEqual(emptyStoredColors());
  });

  it('ignores entries with an invalid shape', () => {
    const bad = { seq: 2, colors: { x: { i: 42, t: 1 }, y: 'red' } };
    window.localStorage.setItem('cg-subject-colors', JSON.stringify(bad));

    const loaded: StoredColors = loadStoredColors();

    expect(loaded.colors).toEqual({});
  });
});

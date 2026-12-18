import { useEffect, useMemo } from 'react';

/** Number of highlighter colours in the palette (`--cg-hl-0` … `--cg-hl-8`). */
export const PALETTE_SIZE = 9;

const STORAGE_KEY = 'cg-subject-colors';

/** The minimum a subject needs to receive a colour. */
export interface ColorSubject {
  subjectId: string;
  clave: string;
}

/** A colour index and the moment (`seq`) the subject was last shown. */
interface StoredEntry {
  i: number;
  t: number;
}

/** Colours remembered on this device, keyed by subject id. */
export interface StoredColors {
  seq: number;
  colors: Record<string, StoredEntry>;
}

export function emptyStoredColors(): StoredColors {
  return { seq: 0, colors: {} };
}

function byClave(a: ColorSubject, b: ColorSubject): number {
  return a.clave.localeCompare(b.clave) || a.subjectId.localeCompare(b.subjectId);
}

/**
 * Assigns a colour index to each subject of a set (data-model: SubjectColorMap).
 *
 * - A subject keeps its stored colour unless another subject of the set uses it;
 *   on a collision the one shown most recently keeps it.
 * - The rest take the first free colour, in key order.
 * - Beyond nine subjects colours repeat in order.
 */
export function assignColors(
  subjects: ColorSubject[],
  stored: StoredColors,
): { colors: Record<string, number>; stored: StoredColors } {
  const unique = [
    ...new Map(subjects.map((subject) => [subject.subjectId, subject])).values(),
  ].sort(byClave);
  const colors: Record<string, number> = {};
  const used = new Set<number>();

  const remembered = unique
    .filter((subject) => stored.colors[subject.subjectId] !== undefined)
    .sort(
      (a, b) =>
        stored.colors[b.subjectId].t - stored.colors[a.subjectId].t ||
        byClave(a, b),
    );

  for (const subject of remembered) {
    const index = stored.colors[subject.subjectId].i;

    if (!used.has(index)) {
      colors[subject.subjectId] = index;
      used.add(index);
    }
  }

  let overflow = 0;

  for (const subject of unique) {
    if (colors[subject.subjectId] !== undefined) {
      continue;
    }

    let index = -1;

    for (let candidate = 0; candidate < PALETTE_SIZE; candidate += 1) {
      if (!used.has(candidate)) {
        index = candidate;
        break;
      }
    }

    if (index === -1) {
      index = overflow % PALETTE_SIZE;
      overflow += 1;
    }

    colors[subject.subjectId] = index;
    used.add(index);
  }

  const seq = stored.seq + 1;
  const nextColors = { ...stored.colors };

  for (const subject of unique) {
    nextColors[subject.subjectId] = { i: colors[subject.subjectId], t: seq };
  }

  return { colors, stored: { seq, colors: nextColors } };
}

function isEntry(value: unknown): value is StoredEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const entry = value as Record<string, unknown>;

  return (
    Number.isInteger(entry.i) &&
    (entry.i as number) >= 0 &&
    (entry.i as number) < PALETTE_SIZE &&
    typeof entry.t === 'number'
  );
}

/** Reads the colours remembered on this device; corrupt data is ignored. */
export function loadStoredColors(): StoredColors {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return emptyStoredColors();
    }

    const parsed = JSON.parse(raw) as Partial<StoredColors>;
    const colors: Record<string, StoredEntry> = {};

    if (parsed && typeof parsed.colors === 'object' && parsed.colors) {
      for (const [id, entry] of Object.entries(parsed.colors)) {
        if (isEntry(entry)) {
          colors[id] = entry;
        }
      }
    }

    return {
      seq: typeof parsed.seq === 'number' ? parsed.seq : 0,
      colors,
    };
  } catch {
    return emptyStoredColors();
  }
}

export function saveStoredColors(stored: StoredColors): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Without storage the colours still work for this session.
  }
}

/**
 * Colour index per subject id for a set of subjects, stable across screens and
 * sessions on this device (FR-005).
 */
export function useSubjectColors(
  subjects: ColorSubject[],
): Record<string, number> {
  const signature = [...new Set(subjects.map((s) => `${s.subjectId}|${s.clave}`))]
    .sort()
    .join(',');

  const result = useMemo(() => {
    const list = signature
      ? signature.split(',').map((item) => {
          const [subjectId, clave] = item.split('|');
          return { subjectId, clave };
        })
      : [];

    return assignColors(list, loadStoredColors());
  }, [signature]);

  useEffect(() => {
    if (signature) {
      saveStoredColors(result.stored);
    }
  }, [result, signature]);

  return result.colors;
}

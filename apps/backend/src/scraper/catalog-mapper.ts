import type { CourseOffering, DiaSemana } from '@course-grid/shared';
import { Weekday } from '../generated/prisma/client.js';

/** A validated class session ready to be persisted. */
export interface NormalizedSession {
  weekday: Weekday;
  startMin: number;
  endMin: number;
  classroom: string;
}

/** An offering with validated sessions and no duplicates. */
export interface NormalizedOffering {
  clave: string;
  materia: string;
  profesor: string;
  seccion: string;
  creditos: number | null;
  sessions: NormalizedSession[];
}

/** Result of normalizing one scrape payload. */
export interface NormalizationResult {
  offerings: NormalizedOffering[];
  skippedOfferings: number;
  skippedSessions: number;
}

const WEEKDAYS: Record<DiaSemana, Weekday> = {
  Lunes: Weekday.MONDAY,
  Martes: Weekday.TUESDAY,
  Miércoles: Weekday.WEDNESDAY,
  Jueves: Weekday.THURSDAY,
  Viernes: Weekday.FRIDAY,
};

/**
 * Converts `H:MM` or `HH:MM` to minutes from midnight. Returns `null` for
 * malformed values or values outside `[0, 1440]`.
 */
export function toMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) {
    return null;
  }

  const total = hours * 60 + minutes;
  return total >= 0 && total <= 1440 ? total : null;
}

/** Maps a Spanish weekday label to the Prisma enum, or `null` if unknown. */
export function toWeekday(dia: string): Weekday | null {
  return (WEEKDAYS as Record<string, Weekday | undefined>)[dia] ?? null;
}

function sameSession(a: NormalizedSession, b: NormalizedSession): boolean {
  return (
    a.weekday === b.weekday &&
    a.startMin === b.startMin &&
    a.endMin === b.endMin &&
    a.classroom === b.classroom
  );
}

/**
 * Validates, deduplicates and groups the scraper output so it can be persisted.
 *
 * - Offerings are identified by `clave + profesor + sección`.
 * - Sessions are identified by `día + inicio + fin + salón`.
 * - Invalid sessions are dropped; an offering left without sessions is dropped.
 */
export function normalizeOfferings(
  input: readonly CourseOffering[],
): NormalizationResult {
  const offerings = new Map<string, NormalizedOffering>();
  let skippedOfferings = 0;
  let skippedSessions = 0;

  for (const raw of input) {
    const clave = raw.clave?.trim() ?? '';
    const materia = raw.materia?.trim() ?? '';
    const profesor = raw.profesor?.trim() ?? '';
    const seccion = raw.seccion?.trim() ?? '';

    if (!clave || !materia || !profesor || !seccion) {
      skippedOfferings += 1;
      continue;
    }

    const sessions: NormalizedSession[] = [];

    for (const session of raw.horarios ?? []) {
      const weekday = toWeekday(session.dia);
      const startMin = toMinutes(session.horaInicio ?? '');
      const endMin = toMinutes(session.horaFin ?? '');
      const classroom = session.salon?.trim() ?? '';

      const valid =
        weekday !== null &&
        startMin !== null &&
        endMin !== null &&
        startMin < endMin &&
        endMin <= 1440 &&
        classroom !== '';

      if (!valid) {
        skippedSessions += 1;
        continue;
      }

      const normalized: NormalizedSession = {
        weekday,
        startMin,
        endMin,
        classroom,
      };

      if (!sessions.some((existing) => sameSession(existing, normalized))) {
        sessions.push(normalized);
      }
    }

    if (sessions.length === 0) {
      skippedOfferings += 1;
      continue;
    }

    const key = `${clave}::${profesor}::${seccion}`;
    const existing = offerings.get(key);

    if (!existing) {
      offerings.set(key, {
        clave,
        materia,
        profesor,
        seccion,
        creditos: raw.creditos ?? null,
        sessions,
      });
      continue;
    }

    for (const session of sessions) {
      if (!existing.sessions.some((item) => sameSession(item, session))) {
        existing.sessions.push(session);
      }
    }
  }

  return {
    offerings: [...offerings.values()].sort(
      (a, b) =>
        a.clave.localeCompare(b.clave) ||
        a.seccion.localeCompare(b.seccion) ||
        a.profesor.localeCompare(b.profesor),
    ),
    skippedOfferings,
    skippedSessions,
  };
}

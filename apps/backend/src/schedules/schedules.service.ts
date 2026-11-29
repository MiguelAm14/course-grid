import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  DiaSemana,
  ScheduleCombination,
  ScheduleGenerationResponse,
  ScheduleSection,
} from '@course-grid/shared';
import { PreferencesService } from '../preferences/preferences.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  applyExclusions,
  applyShift,
  generateCombinations,
} from './schedule-engine.js';
import type { EngineOffering, EngineSubject } from './schedule-engine.js';

const DEFAULT_LIMIT = 50;

const WEEKDAY_LABELS: Record<string, DiaSemana> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
};

const WEEKDAY_ORDER: Record<string, number> = {
  MONDAY: 0,
  TUESDAY: 1,
  WEDNESDAY: 2,
  THURSDAY: 3,
  FRIDAY: 4,
};

/** Formats minutes from midnight as `HH:MM`. */
function formatMinutes(value: number): string {
  const hours = Math.floor(value / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (value % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function toScheduleCombination(
  offerings: EngineOffering[],
): ScheduleCombination {
  const sections: ScheduleSection[] = offerings.map((offering) => ({
    offeringId: offering.id,
    subjectId: offering.subjectId,
    clave: offering.clave,
    materia: offering.materia,
    seccion: offering.seccion,
    profesor: offering.profesor,
    horarios: [...offering.sessions]
      .sort(
        (a, b) =>
          WEEKDAY_ORDER[a.weekday] - WEEKDAY_ORDER[b.weekday] ||
          a.startMin - b.startMin,
      )
      .map((session) => ({
        dia: WEEKDAY_LABELS[session.weekday],
        horaInicio: formatMinutes(session.startMin),
        horaFin: formatMinutes(session.endMin),
        salon: session.classroom,
      })),
  }));

  return {
    id: sections.map((section) => section.offeringId).join('|'),
    sections,
  };
}

/** Generates non-overlapping schedules from the student's preferences. */
@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly preferences: PreferencesService,
  ) {}

  /** Generates every valid combination for the authenticated user. */
  async generate(
    userId: string,
    limit?: number,
  ): Promise<ScheduleGenerationResponse> {
    if (limit !== undefined && (!Number.isInteger(limit) || limit <= 0)) {
      throw new BadRequestException('El límite debe ser un entero positivo.');
    }

    const max = limit ?? DEFAULT_LIMIT;
    const preferences = await this.preferences.getPreferences(userId);

    if (preferences.selectedSubjects.length === 0) {
      throw new BadRequestException('Selecciona al menos una materia.');
    }

    const subjectIds = preferences.selectedSubjects.map(
      (subject) => subject.subjectId,
    );
    const offerings = await this.prisma.courseOffering.findMany({
      where: { isActive: true, subjectId: { in: subjectIds } },
      select: {
        id: true,
        subjectId: true,
        section: true,
        professor: { select: { id: true, name: true } },
        sessions: {
          select: {
            weekday: true,
            startMin: true,
            endMin: true,
            classroom: true,
          },
        },
      },
      orderBy: [{ section: 'asc' }, { professor: { name: 'asc' } }],
    });

    const missingSubjects: string[] = [];
    const strictSubjects: string[] = [];
    const engineSubjects: EngineSubject[] = [];

    for (const selected of preferences.selectedSubjects) {
      const excluded = new Set(
        preferences.exclusions
          .find((entry) => entry.subjectId === selected.subjectId)
          ?.profesores.map((professor) => professor.professorId) ?? [],
      );

      const mapped: EngineOffering[] = offerings
        .filter((offering) => offering.subjectId === selected.subjectId)
        .map((offering): EngineOffering | null => {
          const validSessions = offering.sessions.filter(
            (session) =>
              session.startMin >= 0 &&
              session.endMin <= 1440 &&
              session.startMin < session.endMin,
          );

          if (validSessions.length === 0) {
            return null;
          }

          return {
            id: offering.id,
            subjectId: offering.subjectId,
            clave: selected.clave,
            materia: selected.materia,
            seccion: offering.section,
            professorId: offering.professor.id,
            profesor: offering.professor.name,
            sessions: validSessions,
          } satisfies EngineOffering;
        })
        .filter((offering): offering is EngineOffering => offering !== null);

      if (mapped.length === 0) {
        missingSubjects.push(selected.clave);
        continue;
      }

      const eligible = applyShift(
        applyExclusions(mapped, excluded),
        preferences.shift,
      );

      if (eligible.length === 0) {
        strictSubjects.push(selected.clave);
        continue;
      }

      engineSubjects.push({
        subjectId: selected.subjectId,
        clave: selected.clave,
        offerings: eligible,
      });
    }

    if (missingSubjects.length > 0) {
      return this.empty(
        `No hay ofertas activas para: ${missingSubjects.join(', ')}.`,
      );
    }

    if (strictSubjects.length > 0) {
      return this.empty(
        `Ninguna sección de ${strictSubjects.join(', ')} cumple las exclusiones o el turno configurado.`,
      );
    }

    const allCombinations = generateCombinations(engineSubjects);

    if (allCombinations.length === 0) {
      return this.empty(
        'Las condiciones son demasiado estrictas y no producen combinaciones sin empalmes. Ajusta tus filtros o materias.',
      );
    }

    const combinations = allCombinations
      .slice(0, max)
      .map(toScheduleCombination);

    return {
      combinations,
      total: allCombinations.length,
      returned: combinations.length,
      truncated: allCombinations.length > max,
      emptyReason: null,
    };
  }

  private empty(emptyReason: string): ScheduleGenerationResponse {
    return {
      combinations: [],
      total: 0,
      returned: 0,
      truncated: false,
      emptyReason,
    };
  }
}

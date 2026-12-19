import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  ScheduleCombination,
  ScheduleGenerationResponse,
  ScheduleSection,
} from '@course-grid/shared';
import {
  formatMinutes,
  parseHalfHour,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from '../common/time.js';
import { PreferencesService } from '../preferences/preferences.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  applyExclusions,
  applyHourRange,
  countCombinations,
  generateCombinations,
  sortCombinations,
} from './schedule-engine.js';
import type { EngineOffering, EngineSubject } from './schedule-engine.js';
import type { ScheduleSettings } from './schedule-settings.js';

const DEFAULT_LIMIT = 50;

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
    settings: Partial<ScheduleSettings> = {},
  ): Promise<ScheduleGenerationResponse> {
    const max = settings.limit ?? DEFAULT_LIMIT;
    const sort = settings.sort ?? null;
    const preferences = await this.preferences.getPreferences(userId);

    if (preferences.selectedSubjects.length === 0) {
      throw new BadRequestException('Selecciona al menos una materia.');
    }

    const range = {
      startMin:
        preferences.hours.desde === null
          ? null
          : parseHalfHour(preferences.hours.desde),
      endMin:
        preferences.hours.hasta === null
          ? null
          : parseHalfHour(preferences.hours.hasta),
    };
    const rangeActive = range.startMin !== null || range.endMin !== null;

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
    const excludedSubjects: string[] = [];
    const rangeSubjects: string[] = [];
    const baseSubjects: EngineSubject[] = [];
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

      const base = applyExclusions(mapped, excluded);

      if (base.length === 0) {
        excludedSubjects.push(selected.clave);
        continue;
      }

      baseSubjects.push({
        subjectId: selected.subjectId,
        clave: selected.clave,
        offerings: base,
      });

      const eligible = applyHourRange(base, range);

      if (eligible.length === 0) {
        rangeSubjects.push(selected.clave);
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

    if (excludedSubjects.length > 0) {
      return this.empty(
        `Ninguna sección de ${excludedSubjects.join(', ')} cumple las exclusiones de profesores.`,
      );
    }

    if (rangeSubjects.length > 0) {
      return this.empty(
        `Ninguna sección de ${rangeSubjects.join(', ')} cabe en el rango de horas configurado.`,
        countCombinations(baseSubjects),
      );
    }

    const allCombinations = sortCombinations(
      generateCombinations(engineSubjects),
      sort,
    );
    const totalWithoutFilters = rangeActive
      ? countCombinations(baseSubjects)
      : allCombinations.length;

    if (allCombinations.length === 0) {
      return this.empty(
        'Las condiciones son demasiado estrictas y no producen combinaciones sin empalmes. Ajusta tus filtros o materias.',
        totalWithoutFilters,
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
      totalWithoutFilters,
      blockingFilters: [],
      ignoredPinnedOfferingIds: [],
    };
  }

  private empty(
    emptyReason: string,
    totalWithoutFilters = 0,
  ): ScheduleGenerationResponse {
    return {
      combinations: [],
      total: 0,
      returned: 0,
      truncated: false,
      emptyReason,
      totalWithoutFilters,
      blockingFilters: [],
      ignoredPinnedOfferingIds: [],
    };
  }
}

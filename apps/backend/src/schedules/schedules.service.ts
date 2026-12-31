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
  countCombinations,
  generateCombinations,
  sortCombinations,
} from './schedule-engine.js';
import type { EngineOffering, EngineSubject } from './schedule-engine.js';
import {
  filterSubjects,
  findBlockingFilters,
  hasPanelFilters,
} from './panel-filters.js';
import type { PanelFilters } from './panel-filters.js';
import { describeOverlaps } from './schedule-overlaps.js';
import type { ScheduleSettings } from './schedule-settings.js';

const DEFAULT_LIMIT = 50;

function toScheduleCombination(
  offerings: EngineOffering[],
  marked: ReadonlySet<string>,
): ScheduleCombination {
  const sections: ScheduleSection[] = offerings.map((offering) => ({
    offeringId: offering.id,
    subjectId: offering.subjectId,
    clave: offering.clave,
    materia: offering.materia,
    seccion: offering.seccion,
    professorId: offering.professorId,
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
    overlaps: marked.size === 0 ? [] : describeOverlaps(offerings, marked),
  };
}

/** Generates non-overlapping schedules from the student's preferences. */
@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly preferences: PreferencesService,
  ) {}

  /**
   * Generates every valid combination for the authenticated user, from the
   * subjects selected under their career.
   */
  async generate(
    userId: string,
    planCode: string,
    settings: Partial<ScheduleSettings> = {},
  ): Promise<ScheduleGenerationResponse> {
    const max = settings.limit ?? DEFAULT_LIMIT;
    const sort = settings.sort ?? null;
    const dropped = new Set(settings.droppedSubjectIds ?? []);
    const preferences = await this.preferences.getPreferences(userId, planCode);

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
    const excludedSubjects: string[] = [];
    const baseSubjects: EngineSubject[] = [];
    /** Every usable group of the selection, to tell stale pins apart. */
    const activeGroups = new Map<string, string>();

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

      for (const offering of mapped) {
        activeGroups.set(offering.id, selected.subjectId);
      }

      if (dropped.has(selected.subjectId)) {
        continue;
      }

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
    }

    const pinned = new Map<string, Set<string>>();
    const ignoredPinnedOfferingIds: string[] = [];

    for (const offeringId of settings.pinnedOfferingIds ?? []) {
      const subjectId = activeGroups.get(offeringId);

      if (subjectId === undefined) {
        ignoredPinnedOfferingIds.push(offeringId);
      } else if (!dropped.has(subjectId)) {
        pinned.set(
          subjectId,
          (pinned.get(subjectId) ?? new Set()).add(offeringId),
        );
      }
    }

    const reply = (
      emptyReason: string,
      totalWithoutFilters = 0,
      blockingFilters: ScheduleGenerationResponse['blockingFilters'] = [],
    ): ScheduleGenerationResponse => ({
      combinations: [],
      total: 0,
      returned: 0,
      truncated: false,
      emptyReason,
      totalWithoutFilters,
      blockingFilters,
      ignoredPinnedOfferingIds,
    });

    if (
      preferences.selectedSubjects.every((item) => dropped.has(item.subjectId))
    ) {
      return reply(
        'No queda ninguna materia activa: quitaste todas de esta generación.',
      );
    }

    if (missingSubjects.length > 0) {
      return reply(
        `No hay ofertas activas para: ${missingSubjects.join(', ')}.`,
      );
    }

    if (excludedSubjects.length > 0) {
      return reply(
        `Ninguna sección de ${excludedSubjects.join(', ')} cumple las exclusiones de profesores.`,
      );
    }

    // Only subjects that take part in this generation can use the overlap.
    const overlapSubjectIds = new Set(
      (settings.overlapSubjectIds ?? []).filter((subjectId) =>
        baseSubjects.some((subject) => subject.subjectId === subjectId),
      ),
    );
    const filters: PanelFilters = {
      range: {
        startMin:
          preferences.hours.desde === null
            ? null
            : parseHalfHour(preferences.hours.desde),
        endMin:
          preferences.hours.hasta === null
            ? null
            : parseHalfHour(preferences.hours.hasta),
      },
      maxFreeMinutes: settings.maxFreeMinutes ?? null,
      blockedTimes: settings.blockedTimes ?? [],
      pinned,
      overlapSubjectIds,
    };
    const filtered = hasPanelFilters(filters);
    const { subjects, emptyClaves } = filterSubjects(baseSubjects, filters);

    const allCombinations =
      emptyClaves.length > 0
        ? []
        : sortCombinations(
            generateCombinations(subjects, {
              maxFreeMinutes: filters.maxFreeMinutes,
              overlapSubjectIds,
            }),
            sort,
          );

    if (allCombinations.length === 0) {
      const base = filtered
        ? countCombinations(baseSubjects, { overlapSubjectIds })
        : 0;

      if (base === 0) {
        return reply(
          'Las condiciones son demasiado estrictas y no producen combinaciones sin empalmes. Ajusta tus filtros o materias.',
        );
      }

      const blocking = findBlockingFilters(baseSubjects, filters);

      if (emptyClaves.length > 0) {
        return reply(
          `Ninguna sección de ${emptyClaves.join(', ')} cumple los filtros activos (rango de horas, horarios apartados o grupo fijado).`,
          base,
          blocking,
        );
      }

      return reply(
        blocking.length > 0
          ? 'Los filtros activos no dejan ninguna opción. Quitar uno de los señalados devuelve opciones.'
          : 'Los filtros activos, en conjunto, no dejan ninguna opción. Quita más de uno para ver opciones.',
        base,
        blocking,
      );
    }

    const combinations = allCombinations
      .slice(0, max)
      .map((combination) =>
        toScheduleCombination(combination, overlapSubjectIds),
      );

    return {
      combinations,
      total: allCombinations.length,
      returned: combinations.length,
      truncated: allCombinations.length > max,
      emptyReason: null,
      totalWithoutFilters: filtered
        ? countCombinations(baseSubjects, { overlapSubjectIds })
        : allCombinations.length,
      blockingFilters: [],
      ignoredPinnedOfferingIds,
    };
  }
}

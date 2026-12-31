import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CatalogOfferingsResponse,
  CatalogPlanSummary,
  DiaSemana,
  ProfessorRef,
  SubjectSearchResponse,
  SubjectSearchResult,
} from '@course-grid/shared';
import { ScrapeStatus, Weekday } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const WEEKDAY_LABELS: Record<Weekday, DiaSemana> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
};

const WEEKDAY_ORDER: Record<Weekday, number> = {
  MONDAY: 0,
  TUESDAY: 1,
  WEDNESDAY: 2,
  THURSDAY: 3,
  FRIDAY: 4,
};

/** Formats minutes from midnight as `HH:MM`. */
export function formatMinutes(value: number): string {
  const hours = Math.floor(value / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (value % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Read-only queries over the active catalog. */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lists every plan with its subject/offering counts and last refresh. */
  async listPlans(): Promise<CatalogPlanSummary[]> {
    const plans = await this.prisma.academicPlan.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        _count: { select: { subjects: true } },
      },
      orderBy: [{ name: { sort: 'asc', nulls: 'last' } }, { code: 'asc' }],
    });

    if (plans.length === 0) {
      return [];
    }

    const planIds = plans.map((plan) => plan.id);

    const [activeCounts, successes] = await Promise.all([
      Promise.all(
        planIds.map((planId) =>
          this.prisma.courseOffering.count({
            where: { isActive: true, subject: { planId } },
          }),
        ),
      ),
      this.prisma.scrapeRun.findMany({
        where: { planId: { in: planIds }, status: ScrapeStatus.SUCCESS },
        orderBy: { startedAt: 'desc' },
        select: { planId: true, startedAt: true },
      }),
    ]);

    const lastSuccessByPlan = new Map<string, Date>();
    for (const run of successes) {
      if (!lastSuccessByPlan.has(run.planId)) {
        lastSuccessByPlan.set(run.planId, run.startedAt);
      }
    }

    return plans.map((plan, index) => ({
      code: plan.code,
      name: plan.name,
      subjects: plan._count.subjects,
      activeOfferings: activeCounts[index],
      lastSuccessAt: lastSuccessByPlan.get(plan.id)?.toISOString() ?? null,
    }));
  }

  /**
   * Searches the plan's offered subjects (at least one active group) by clave
   * or name, with their professors.
   */
  async searchSubjects(
    planCode: string,
    query?: string,
  ): Promise<SubjectSearchResponse> {
    const code = planCode?.trim();
    if (!code) {
      throw new BadRequestException('El parámetro plan es obligatorio.');
    }

    const text = query?.trim() ?? '';
    const subjects = await this.prisma.subject.findMany({
      where: {
        plan: { code },
        offerings: { some: { isActive: true } },
        ...(text
          ? {
              OR: [
                { code: { contains: text, mode: 'insensitive' as const } },
                { name: { contains: text, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        credits: true,
        offerings: {
          where: { isActive: true },
          select: { professor: { select: { id: true, name: true } } },
        },
      },
      orderBy: { code: 'asc' },
    });

    const results: SubjectSearchResult[] = subjects
      .map((subject) => {
        const professors = new Map<string, ProfessorRef>();

        for (const offering of subject.offerings) {
          professors.set(offering.professor.id, {
            professorId: offering.professor.id,
            nombre: offering.professor.name,
          });
        }

        return {
          subjectId: subject.id,
          clave: subject.code,
          materia: subject.name,
          creditos: subject.credits,
          profesores: [...professors.values()].sort((a, b) =>
            a.nombre.localeCompare(b.nombre),
          ),
        };
      })
      .sort((a, b) => a.clave.localeCompare(b.clave));

    return { plan: code, query: text, subjects: results };
  }

  /** Returns the active offerings of a plan, ordered deterministically. */
  async getOfferings(planCode: string): Promise<CatalogOfferingsResponse> {
    const code = planCode?.trim();
    if (!code) {
      throw new BadRequestException('El parámetro plan es obligatorio.');
    }

    const plan = await this.prisma.academicPlan.findUnique({
      where: { code },
      select: { id: true, code: true },
    });

    if (!plan) {
      throw new NotFoundException(`El plan "${code}" no existe.`);
    }

    const [offerings, lastSuccess] = await Promise.all([
      this.prisma.courseOffering.findMany({
        where: { isActive: true, subject: { planId: plan.id } },
        include: {
          subject: { select: { code: true, name: true, credits: true } },
          professor: { select: { name: true } },
          sessions: true,
        },
      }),
      this.prisma.scrapeRun.findFirst({
        where: { planId: plan.id, status: ScrapeStatus.SUCCESS },
        orderBy: { startedAt: 'desc' },
        select: { startedAt: true },
      }),
    ]);

    const response = offerings
      .map((offering) => ({
        id: offering.id,
        clave: offering.subject.code,
        materia: offering.subject.name,
        creditos: offering.subject.credits,
        profesor: offering.professor.name,
        seccion: offering.section,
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
      }))
      .sort(
        (a, b) =>
          a.clave.localeCompare(b.clave) ||
          a.seccion.localeCompare(b.seccion) ||
          a.profesor.localeCompare(b.profesor),
      );

    return {
      plan: plan.code,
      generatedAt: (lastSuccess?.startedAt ?? new Date()).toISOString(),
      offerings: response,
    };
  }
}

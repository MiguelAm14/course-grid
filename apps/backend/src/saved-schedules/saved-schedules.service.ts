import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  SaveScheduleRequest,
  SavedScheduleResponse,
  SavedScheduleSection,
} from '@course-grid/shared';
import {
  formatMinutes,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from '../common/time.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { describeOverlaps } from '../schedules/schedule-overlaps.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SCHEDULE_SELECT = {
  id: true,
  name: true,
  createdAt: true,
  items: {
    select: {
      offering: {
        select: {
          id: true,
          section: true,
          isActive: true,
          subject: { select: { id: true, code: true, name: true } },
          professor: { select: { name: true } },
          sessions: {
            select: {
              weekday: true,
              startMin: true,
              endMin: true,
              classroom: true,
            },
          },
        },
      },
    },
  },
} as const;

interface SelectedSchedule {
  id: string;
  name: string;
  createdAt: Date;
  items: Array<{
    offering: {
      id: string;
      section: string;
      isActive: boolean;
      subject: { id: string; code: string; name: string };
      professor: { name: string };
      sessions: Array<{
        weekday: string;
        startMin: number;
        endMin: number;
        classroom: string;
      }>;
    };
  }>;
}

function toResponse(schedule: SelectedSchedule): SavedScheduleResponse {
  const sections: SavedScheduleSection[] = schedule.items
    .map(({ offering }) => ({
      offeringId: offering.id,
      subjectId: offering.subject.id,
      clave: offering.subject.code,
      materia: offering.subject.name,
      seccion: offering.section,
      profesor: offering.professor.name,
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
      isActive: offering.isActive,
    }))
    .sort(
      (a, b) =>
        a.clave.localeCompare(b.clave) || a.seccion.localeCompare(b.seccion),
    );

  return {
    id: schedule.id,
    name: schedule.name,
    createdAt: schedule.createdAt.toISOString(),
    sections,
    // The marks used when it was generated are not stored: any overlap in a
    // saved schedule can only come from the opt-in rule.
    overlaps: describeOverlaps(
      schedule.items.map(({ offering }) => ({
        id: offering.id,
        subjectId: offering.subject.id,
        clave: offering.subject.code,
        materia: offering.subject.name,
        seccion: offering.section,
        professorId: '',
        profesor: offering.professor.name,
        sessions: offering.sessions,
      })),
      null,
    ),
  };
}

/** Saves, lists and deletes the student's favorite schedules. */
@Injectable()
export class SavedSchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves a combination as a schedule owned by the user. Every section must
   * belong to the student's career.
   */
  async save(
    userId: string,
    dto: SaveScheduleRequest,
    planCode: string,
  ): Promise<SavedScheduleResponse> {
    const name = this.cleanName(dto?.name);

    const offeringIds = dto?.offeringIds;
    if (!Array.isArray(offeringIds) || offeringIds.length === 0) {
      throw new BadRequestException('Selecciona al menos una sección.');
    }

    const uniqueOfferingIds = [...new Set(offeringIds)];
    if (
      uniqueOfferingIds.some(
        (offeringId) =>
          typeof offeringId !== 'string' || !UUID_PATTERN.test(offeringId),
      )
    ) {
      throw new BadRequestException(
        'Los identificadores de sección no son válidos.',
      );
    }

    const offerings = await this.prisma.courseOffering.findMany({
      where: {
        id: { in: uniqueOfferingIds },
        subject: { plan: { code: planCode } },
      },
      select: { id: true },
    });

    if (offerings.length !== uniqueOfferingIds.length) {
      throw new NotFoundException('Alguna de las secciones no existe.');
    }

    const signature = [...uniqueOfferingIds].sort().join('|');
    const existing = await this.prisma.savedSchedule.findMany({
      where: { userId },
      select: { id: true, items: { select: { offeringId: true } } },
    });
    const duplicate = existing.some(
      (schedule) =>
        schedule.items
          .map((item) => item.offeringId)
          .sort()
          .join('|') === signature,
    );

    if (duplicate) {
      throw new ConflictException('Ya guardaste esta combinación de horario.');
    }

    const created = await this.prisma.savedSchedule.create({
      data: {
        userId,
        name,
        items: {
          createMany: {
            data: uniqueOfferingIds.map((offeringId) => ({ offeringId })),
          },
        },
      },
      select: SCHEDULE_SELECT,
    });

    return toResponse(created);
  }

  /**
   * Lists the schedules the user saved under their career, newest first.
   * Schedules of other careers stay stored and come back with their career.
   */
  async list(
    userId: string,
    planCode: string,
  ): Promise<SavedScheduleResponse[]> {
    const schedules = await this.prisma.savedSchedule.findMany({
      where: {
        userId,
        items: {
          some: { offering: { subject: { plan: { code: planCode } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      select: SCHEDULE_SELECT,
    });

    return schedules.map(toResponse);
  }

  /** Renames a schedule owned by the user; nothing else about it changes. */
  async rename(
    userId: string,
    id: string,
    rawName: string,
  ): Promise<SavedScheduleResponse> {
    const name = this.cleanName(rawName);

    const result = await this.prisma.savedSchedule.updateMany({
      where: { id, userId },
      data: { name },
    });

    if (result.count === 0) {
      throw new NotFoundException('El horario no existe.');
    }

    const renamed = await this.prisma.savedSchedule.findFirst({
      where: { id, userId },
      select: SCHEDULE_SELECT,
    });

    if (!renamed) {
      throw new NotFoundException('El horario no existe.');
    }

    return toResponse(renamed);
  }

  private cleanName(rawName: unknown): string {
    const name = typeof rawName === 'string' ? rawName.trim() : '';

    if (!name) {
      throw new BadRequestException('El nombre del horario es obligatorio.');
    }

    return name;
  }

  /** Deletes a schedule owned by the user. */
  async remove(userId: string, id: string): Promise<void> {
    const result = await this.prisma.savedSchedule.deleteMany({
      where: { id, userId },
    });

    if (result.count === 0) {
      throw new NotFoundException('El horario no existe.');
    }
  }
}

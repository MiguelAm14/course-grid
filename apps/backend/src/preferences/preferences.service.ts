import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ExclusionResponse,
  HourRange,
  PreferencesResponse,
  ProfessorRef,
  SelectedSubject,
  SelectionResponse,
  Shift,
  ShiftPayload,
  SubjectExclusions,
} from '@course-grid/shared';
import {
  rangeFromShift,
  shiftFromRange,
  toHourRange,
} from '../common/hour-range.js';
import type { StoredHourRange } from '../common/hour-range.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Reads and updates the student's schedule preferences. */
@Injectable()
export class PreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the cart, professor exclusions and hour range of the user. */
  async getPreferences(userId: string): Promise<PreferencesResponse> {
    const [user, selections, exclusions] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { earliestStartMin: true, latestEndMin: true },
      }),
      this.prisma.subjectSelection.findMany({
        where: { userId },
        select: {
          subject: {
            select: { id: true, code: true, name: true, credits: true },
          },
        },
      }),
      this.prisma.professorExclusion.findMany({
        where: { userId },
        select: {
          subjectId: true,
          subject: { select: { code: true } },
          professor: { select: { id: true, name: true } },
        },
      }),
    ]);

    const selectedSubjects: SelectedSubject[] = selections
      .map((selection) => ({
        subjectId: selection.subject.id,
        clave: selection.subject.code,
        materia: selection.subject.name,
        creditos: selection.subject.credits,
      }))
      .sort((a, b) => a.clave.localeCompare(b.clave));

    const bySubject = new Map<
      string,
      { code: string; profesores: ProfessorRef[] }
    >();

    for (const exclusion of exclusions) {
      const entry = bySubject.get(exclusion.subjectId) ?? {
        code: exclusion.subject.code,
        profesores: [],
      };

      entry.profesores.push({
        professorId: exclusion.professor.id,
        nombre: exclusion.professor.name,
      });
      bySubject.set(exclusion.subjectId, entry);
    }

    const groupedExclusions: SubjectExclusions[] = [...bySubject.entries()]
      .sort(([, a], [, b]) => a.code.localeCompare(b.code))
      .map(([subjectId, entry]) => ({
        subjectId,
        profesores: [...entry.profesores].sort((a, b) =>
          a.nombre.localeCompare(b.nombre),
        ),
      }));

    const range: StoredHourRange = user ?? {
      earliestStartMin: null,
      latestEndMin: null,
    };

    return {
      selectedSubjects,
      exclusions: groupedExclusions,
      hours: toHourRange(range),
      shift: shiftFromRange(range),
    };
  }

  /** Adds a subject to the cart; repeating it is idempotent. */
  async addSelection(
    subjectId: string,
    userId: string,
  ): Promise<SelectionResponse> {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true },
    });

    if (!subject) {
      throw new NotFoundException(`La materia "${subjectId}" no existe.`);
    }

    await this.prisma.subjectSelection.upsert({
      where: { userId_subjectId: { userId, subjectId } },
      create: { userId, subjectId },
      update: {},
    });

    return { subjectId };
  }

  /** Removes a subject from the cart; repeating it is idempotent. */
  async removeSelection(subjectId: string, userId: string): Promise<void> {
    await this.prisma.subjectSelection.deleteMany({
      where: { userId, subjectId },
    });
  }

  /** Excludes a professor from a subject; repeating it is idempotent. */
  async addExclusion(
    subjectId: string,
    professorId: string,
    userId: string,
  ): Promise<ExclusionResponse> {
    const [subject, professor] = await Promise.all([
      this.prisma.subject.findUnique({
        where: { id: subjectId },
        select: { id: true },
      }),
      this.prisma.professor.findUnique({
        where: { id: professorId },
        select: { id: true },
      }),
    ]);

    if (!subject) {
      throw new NotFoundException(`La materia "${subjectId}" no existe.`);
    }

    if (!professor) {
      throw new NotFoundException(`El profesor "${professorId}" no existe.`);
    }

    await this.prisma.professorExclusion.upsert({
      where: {
        userId_subjectId_professorId: { userId, subjectId, professorId },
      },
      create: { userId, subjectId, professorId },
      update: {},
    });

    return { subjectId, professorId };
  }

  /** Re-enables a professor; repeating it is idempotent. */
  async removeExclusion(
    subjectId: string,
    professorId: string,
    userId: string,
  ): Promise<void> {
    await this.prisma.professorExclusion.deleteMany({
      where: { userId, subjectId, professorId },
    });
  }

  /** Stores the hour range of the user and returns it as the API shows it. */
  async setHours(userId: string, range: StoredHourRange): Promise<HourRange> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        earliestStartMin: range.earliestStartMin,
        latestEndMin: range.latestEndMin,
      },
      select: { earliestStartMin: true, latestEndMin: true },
    });

    return toHourRange(user);
  }

  /**
   * Temporary adapter: the old shift is stored as the range that replaced it.
   * It goes away with the shift control in the UI phase.
   */
  async setShift(userId: string, shift: Shift): Promise<ShiftPayload> {
    await this.setHours(userId, rangeFromShift(shift));

    return { shift };
  }
}

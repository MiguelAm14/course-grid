import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApprovalResponse,
  ProgressResponse,
  ProgressSubject,
} from '@course-grid/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** Reads and updates the student's visual progress over the catalog. */
@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists the plan's subjects that the portal offers now (at least one active
   * group) with the user's approval flag. Approvals of subjects that are not
   * offered are kept and come back if the subject is offered again.
   */
  async listSubjects(
    planCode: string,
    userId: string,
  ): Promise<ProgressResponse> {
    const code = planCode.trim();

    const [subjects, approvals] = await Promise.all([
      this.prisma.subject.findMany({
        where: { plan: { code }, offerings: { some: { isActive: true } } },
        select: { id: true, code: true, name: true, credits: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.approvedSubject.findMany({
        where: { userId },
        select: { subjectId: true },
      }),
    ]);

    const approvedIds = new Set(approvals.map((entry) => entry.subjectId));
    const progressSubjects: ProgressSubject[] = subjects
      .map((subject) => ({
        subjectId: subject.id,
        clave: subject.code,
        materia: subject.name,
        creditos: subject.credits,
        approved: approvedIds.has(subject.id),
      }))
      .sort((a, b) => a.clave.localeCompare(b.clave));

    return { plan: code, subjects: progressSubjects };
  }

  /**
   * Marks or unmarks a subject of the student's career; both directions are
   * idempotent. A subject of another career does not exist for this account.
   */
  async setApproval(
    subjectId: string,
    userId: string,
    approved: boolean,
    planCode: string,
  ): Promise<ApprovalResponse> {
    const subject = await this.prisma.subject.findFirst({
      where: { id: subjectId, plan: { code: planCode } },
      select: { id: true },
    });

    if (!subject) {
      throw new NotFoundException(`La materia "${subjectId}" no existe.`);
    }

    if (approved) {
      await this.prisma.approvedSubject.upsert({
        where: { userId_subjectId: { userId, subjectId } },
        create: { userId, subjectId },
        update: {},
      });
    } else {
      await this.prisma.approvedSubject.deleteMany({
        where: { userId, subjectId },
      });
    }

    return { subjectId, approved };
  }
}

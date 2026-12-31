import { Injectable, Logger } from '@nestjs/common';
import type { ScrapeRunCounts } from '@course-grid/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NormalizedOffering } from './catalog-mapper.js';
import { ScrapeError } from './scrape-error.js';

/**
 * Persists a normalized catalog snapshot in one transaction: upserts the plan,
 * subjects, professors and offerings, replaces the sessions and deactivates the
 * offerings that disappeared from the source.
 */
@Injectable()
export class CatalogPersistenceService {
  private readonly logger = new Logger(CatalogPersistenceService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves the careers listed by the portal: creates the new ones and updates a
   * changed name. Careers the portal no longer lists are left untouched.
   */
  async upsertPlanNames(
    plans: readonly { code: string; name: string }[],
  ): Promise<void> {
    if (plans.length === 0) {
      return;
    }

    await this.prisma.$transaction(
      plans.map((plan) =>
        this.prisma.academicPlan.upsert({
          where: { code: plan.code },
          update: { name: plan.name },
          create: { code: plan.code, name: plan.name },
          select: { id: true },
        }),
      ),
    );
  }

  async persist(
    planCode: string,
    offerings: readonly NormalizedOffering[],
  ): Promise<ScrapeRunCounts> {
    if (offerings.length === 0) {
      throw new ScrapeError(
        'EMPTY_RESULT',
        'El portal no devolvió ofertas válidas.',
      );
    }

    const lastSeenAt = new Date();

    return this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const plan = await tx.academicPlan.upsert({
          where: { code: planCode },
          update: {},
          create: { code: planCode },
          select: { id: true },
        });

        const existing = await tx.courseOffering.findMany({
          where: { subject: { planId: plan.id } },
          select: {
            subject: { select: { code: true } },
            professor: { select: { name: true } },
            section: true,
          },
        });

        const existingKeys = new Set(
          existing.map(
            (item) =>
              `${item.subject.code}::${item.professor.name}::${item.section}`,
          ),
        );

        const seenOfferingIds: string[] = [];
        let offeringsNew = 0;
        let offeringsUpdated = 0;

        for (const item of offerings) {
          const subject = await tx.subject.upsert({
            where: { planId_code: { planId: plan.id, code: item.clave } },
            update: { name: item.materia, credits: item.creditos },
            create: {
              planId: plan.id,
              code: item.clave,
              name: item.materia,
              credits: item.creditos,
            },
            select: { id: true },
          });

          const professor = await tx.professor.upsert({
            where: { name: item.profesor },
            update: {},
            create: { name: item.profesor },
            select: { id: true },
          });

          const offering = await tx.courseOffering.upsert({
            where: {
              subjectId_professorId_section: {
                subjectId: subject.id,
                professorId: professor.id,
                section: item.seccion,
              },
            },
            update: { isActive: true, lastSeenAt },
            create: {
              subjectId: subject.id,
              professorId: professor.id,
              section: item.seccion,
              isActive: true,
              lastSeenAt,
            },
            select: { id: true },
          });

          if (
            existingKeys.has(`${item.clave}::${item.profesor}::${item.seccion}`)
          ) {
            offeringsUpdated += 1;
          } else {
            offeringsNew += 1;
          }

          await tx.classSession.deleteMany({
            where: { offeringId: offering.id },
          });
          await tx.classSession.createMany({
            data: item.sessions.map((session) => ({
              offeringId: offering.id,
              weekday: session.weekday,
              startMin: session.startMin,
              endMin: session.endMin,
              classroom: session.classroom,
            })),
          });

          seenOfferingIds.push(offering.id);
        }

        const deactivated = await tx.courseOffering.updateMany({
          where: {
            subject: { planId: plan.id },
            isActive: true,
            id: { notIn: seenOfferingIds },
          },
          data: { isActive: false },
        });

        const counts: ScrapeRunCounts = {
          offeringsFound: offerings.length,
          offeringsNew,
          offeringsUpdated,
          offeringsDeactivated: deactivated.count,
        };

        this.logger.debug(
          `Persisted plan ${planCode}: ${counts.offeringsFound} found, ` +
            `${counts.offeringsNew} new, ${counts.offeringsUpdated} updated, ` +
            `${counts.offeringsDeactivated} deactivated`,
        );

        return counts;
      },
      { timeout: 30_000, maxWait: 5_000 },
    );
  }
}

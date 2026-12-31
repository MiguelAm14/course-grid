import { Injectable, NotFoundException } from '@nestjs/common';
import type { AccountPlanResponse } from '@course-grid/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** The student's account settings that are not identity. */
@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sets the career of the account. Only `User.planId` changes: nothing of the
   * student's data is deleted (spec 010, FR-016). Repeating it is idempotent.
   */
  async setPlan(
    userId: string,
    planCode: string,
  ): Promise<AccountPlanResponse> {
    const plan = await this.prisma.academicPlan.findUnique({
      where: { code: planCode },
      select: { id: true, code: true },
    });

    if (!plan) {
      throw new NotFoundException(`El plan "${planCode}" no existe.`);
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { planId: plan.id },
    });

    return { plan: plan.code };
  }
}

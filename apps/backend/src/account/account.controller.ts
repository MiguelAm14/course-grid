import {
  BadRequestException,
  Body,
  Controller,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { AccountPlanResponse, AuthUser } from '@course-grid/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AccountService } from './account.service.js';
import { UpdateAccountPlanDto } from './dto/update-account-plan.dto.js';

const MAX_PLAN_CODE_LENGTH = 10;

/** Settings of the authenticated student's account. */
@Controller('account')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly account: AccountService) {}

  /** Picks or changes the student's career. */
  @Put('plan')
  async setPlan(
    @Body() dto: UpdateAccountPlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AccountPlanResponse> {
    const plan = typeof dto?.plan === 'string' ? dto.plan.trim() : '';

    if (!plan || plan.length > MAX_PLAN_CODE_LENGTH) {
      throw new BadRequestException(
        'La carrera es obligatoria y tiene como máximo 10 caracteres.',
      );
    }

    return this.account.setPlan(user.id, plan);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { loadAuthConfig } from '../auth/auth.config.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes guests that have not been used for `GUEST_SESSION_DAYS`. */
@Injectable()
export class GuestCleanupService {
  private readonly logger = new Logger(GuestCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Daily run for local development; production uses the workflow step. */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async handleCron(): Promise<void> {
    await this.deleteInactive();
  }

  /** Deletes idle guests (the cascade removes their data). Returns the count. */
  async deleteInactive(now: Date = new Date()): Promise<number> {
    const { guestSessionDays } = loadAuthConfig(this.config);
    const cutoff = new Date(now.getTime() - guestSessionDays * DAY_MS);

    const { count } = await this.prisma.user.deleteMany({
      where: { isGuest: true, lastSeenAt: { lt: cutoff } },
    });
    this.logger.log(`Deleted ${count} inactive guest(s)`);

    return count;
  }
}

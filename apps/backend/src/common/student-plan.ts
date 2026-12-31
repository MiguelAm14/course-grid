import { ConflictException } from '@nestjs/common';
import type { AuthUser } from '@course-grid/shared';

/**
 * The career the student's data is read and written under (spec 010). The
 * server takes it from the session, never from the client. An account that has
 * not picked a career yet gets a 409.
 */
export function requirePlan(user: Pick<AuthUser, 'plan'>): string {
  if (!user.plan) {
    throw new ConflictException('Elige tu carrera primero.');
  }

  return user.plan;
}

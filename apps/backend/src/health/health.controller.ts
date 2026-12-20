import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@course-grid/shared';

/**
 * Cheap liveness check for the hosting health check and for waking the server
 * before a scheduled refresh. It does not touch the database, so it answers
 * while the database is suspended.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}

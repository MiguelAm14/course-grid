import { createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '@course-grid/shared';
import type { Request } from 'express';
import type { AuthenticatedSession } from '../auth.service.js';

/** Injects the user resolved by `JwtAuthGuard`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthenticatedSession }>();

    return request.auth?.user;
  },
);

/** Injects the full session (user + expiration) resolved by `JwtAuthGuard`. */
export const CurrentSession = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): AuthenticatedSession | undefined => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthenticatedSession }>();

    return request.auth;
  },
);

import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { loadAuthConfig } from './auth/auth.config.js';

/**
 * API responses carry student data and, in production, pass through the static
 * site's rewrite (a CDN). None of them may be cached.
 */
function noStore(_request: Request, response: Response, next: NextFunction) {
  response.setHeader('Cache-Control', 'no-store');
  next();
}

/** Settings shared by the server and the e2e tests that need the real setup. */
export function configureApp(app: INestApplication): void {
  const authConfig = loadAuthConfig(app.get(ConfigService));

  // Behind Render's proxy `req.ip` is the proxy unless the hops are declared.
  const hops = Number(app.get(ConfigService).get<string>('TRUST_PROXY'));
  if (Number.isInteger(hops) && hops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', hops);
  }

  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.use(noStore);
  app.enableCors({
    origin: authConfig.frontendUrl,
    credentials: true,
  });
}

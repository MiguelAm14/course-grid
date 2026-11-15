import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { loadAuthConfig } from './auth/auth.config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const authConfig = loadAuthConfig(config);

  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.enableCors({
    origin: authConfig.frontendUrl,
    credentials: true,
  });
  // Ensure Prisma disconnects cleanly on SIGTERM/SIGINT.
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();

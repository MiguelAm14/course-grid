import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AccountModule } from './account/account.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { GuestsModule } from './guests/guests.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PreferencesModule } from './preferences/preferences.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { SavedSchedulesModule } from './saved-schedules/saved-schedules.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';
import { ScraperModule } from './scraper/scraper.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    HealthModule,
    AuthModule,
    AccountModule,
    ScraperModule,
    GuestsModule,
    CatalogModule,
    ProgressModule,
    PreferencesModule,
    SchedulesModule,
    SavedSchedulesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

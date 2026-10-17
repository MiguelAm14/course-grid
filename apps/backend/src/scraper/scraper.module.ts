import { Module } from '@nestjs/common';
import { AspNetFormClient } from './aspnet-form.client.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { HorariosScraperService } from './horarios-scraper.service.js';
import { ScraperController } from './scraper.controller.js';

@Module({
  controllers: [ScraperController],
  providers: [AspNetFormClient, HorariosHtmlParser, HorariosScraperService],
  exports: [HorariosScraperService],
})
export class ScraperModule {}

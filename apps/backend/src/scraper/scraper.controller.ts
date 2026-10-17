import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { CourseOffering } from '@course-grid/shared';
import { HorariosScraperService } from './horarios-scraper.service.js';
import { ConsultarHorariosDto } from './dto/consultar-horarios.dto.js';

@Controller('scraper')
export class ScraperController {
  constructor(private readonly scraper: HorariosScraperService) {}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: ConsultarHorariosDto): Promise<CourseOffering[]> {
    return this.scraper.consultar(dto);
  }
}

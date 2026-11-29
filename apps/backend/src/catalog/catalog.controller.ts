import { Controller, Get, Query } from '@nestjs/common';
import type {
  CatalogOfferingsResponse,
  CatalogPlanSummary,
  SubjectSearchResponse,
} from '@course-grid/shared';
import { CatalogService } from './catalog.service.js';
import { CatalogQueryDto } from './dto/catalog-query.dto.js';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('plans')
  listPlans(): Promise<CatalogPlanSummary[]> {
    return this.catalog.listPlans();
  }

  @Get('subjects')
  searchSubjects(
    @Query('plan') plan: string,
    @Query('q') q: string | undefined,
  ): Promise<SubjectSearchResponse> {
    return this.catalog.searchSubjects(plan, q);
  }

  @Get('offerings')
  listOfferings(
    @Query() query: CatalogQueryDto,
  ): Promise<CatalogOfferingsResponse> {
    return this.catalog.getOfferings(query.plan);
  }
}

import { Injectable } from '@nestjs/common';
import type { CourseOffering } from '@course-grid/shared';
import { HORARIOS_URL } from './constants.js';
import {
  HorariosHtmlParser,
  type PortalPlanOption,
} from './horarios-html.parser.js';
import { PortalClient } from './portal.client.js';

/** A parsed timetable page: the groups of the plan and the listed careers. */
export interface PortalPage {
  offerings: CourseOffering[];
  plans: PortalPlanOption[];
}

/** Downloads a plan's timetable page from the portal and parses it. */
@Injectable()
export class HorariosScraperService {
  constructor(
    private readonly client: PortalClient,
    private readonly parser: HorariosHtmlParser,
  ) {}

  /** One download, parsed twice: the groups and the career list. */
  async fetchPage(planCode: string): Promise<PortalPage> {
    const html = await this.client.getHtml(planUrl(planCode));
    return {
      offerings: this.parser.parseHorariosTable(html, new Date().toISOString()),
      plans: this.parser.parsePlanOptions(html),
    };
  }
}

/** URL of a plan's page, for example `…/horarios/?plan=1`. */
export function planUrl(planCode: string): string {
  const url = new URL(HORARIOS_URL);
  url.searchParams.set('plan', planCode);
  return url.toString();
}

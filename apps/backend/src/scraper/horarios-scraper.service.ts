import { Injectable } from '@nestjs/common';
import type { CourseOffering } from '@course-grid/shared';
import { HORARIOS_URL } from './constants.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { PortalClient } from './portal.client.js';

/** Downloads a plan's timetable page from the portal and parses its groups. */
@Injectable()
export class HorariosScraperService {
  constructor(
    private readonly client: PortalClient,
    private readonly parser: HorariosHtmlParser,
  ) {}

  async fetchOfferings(planCode: string): Promise<CourseOffering[]> {
    const html = await this.client.getHtml(planUrl(planCode));
    return this.parser.parseHorariosTable(html, new Date().toISOString());
  }
}

/** URL of a plan's page, for example `…/horarios/?plan=1`. */
export function planUrl(planCode: string): string {
  const url = new URL(HORARIOS_URL);
  url.searchParams.set('plan', planCode);
  return url.toString();
}

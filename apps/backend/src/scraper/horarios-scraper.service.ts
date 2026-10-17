import { BadRequestException, Injectable } from '@nestjs/common';
import type { AspNetHiddenTokens, CourseOffering } from '@course-grid/shared';
import { AspNetFormClient } from './aspnet-form.client.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { ConsultarHorariosDto } from './dto/consultar-horarios.dto.js';
import { DEFAULT_BUTTON_VALUE, HORARIOS_URL } from './constants.js';

/**
 * Orchestrates the two-step Web Forms flow:
 *  1. GET the form and extract the security tokens.
 *  2. POST the form with those tokens and parse the results table.
 */
@Injectable()
export class HorariosScraperService {
  constructor(
    private readonly client: AspNetFormClient,
    private readonly parser: HorariosHtmlParser,
  ) {}

  async consultar(dto: ConsultarHorariosDto): Promise<CourseOffering[]> {
    if (!dto.ddlPlan) {
      throw new BadRequestException('El parámetro ddlPlan es obligatorio.');
    }

    const cookies = new Map<string, string>();

    const { html: formHtml } = await this.client.get(HORARIOS_URL, cookies);
    const tokens = this.parser.extractHiddenTokens(formHtml);

    const payload = this.buildPayload(tokens, dto);
    const { html: resultsHtml } = await this.client.postForm(
      HORARIOS_URL,
      payload,
      cookies,
    );

    return this.parser.parseHorariosTable(
      resultsHtml,
      new Date().toISOString(),
    );
  }

  private buildPayload(
    tokens: AspNetHiddenTokens,
    dto: ConsultarHorariosDto,
  ): Record<string, string> {
    const { ddlPlan, ...extra } = dto;
    const payload: Record<string, string> = {};

    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined) {
        payload[key] = value;
      }
    }

    payload.ddlPlan = ddlPlan;
    // ASP.NET only runs the search handler when the submit button is present in
    // the POST, so the field is required. Its value is ignored by the server;
    // it is assigned after the extra fields so it can never be overridden.
    payload.btnConsultar = DEFAULT_BUTTON_VALUE;

    // Security tokens are injected last so they can never be overridden.
    return Object.assign(payload, tokens);
  }
}

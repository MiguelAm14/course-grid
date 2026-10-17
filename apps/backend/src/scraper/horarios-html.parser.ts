import { Injectable } from '@nestjs/common';
import { load } from 'cheerio';
import type {
  AspNetHiddenTokens,
  CourseOffering,
  CourseSession,
  DiaSemana,
} from '@course-grid/shared';
import { HORARIOS_TABLE_SELECTOR } from './constants.js';

const DIAS: readonly DiaSemana[] = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
];

/** First weekday column in the results grid (clave, grupo, materia, horario). */
const PRIMER_DIA = 5;

/** Pure HTML-to-model transformations. Holds no state and performs no I/O. */
@Injectable()
export class HorariosHtmlParser {
  /** Reads the three ASP.NET security fields needed to submit the form. */
  extractHiddenTokens(html: string): AspNetHiddenTokens {
    const $ = load(html);
    const valueOf = (id: string): string => $(id).attr('value') ?? '';

    return {
      __VIEWSTATE: valueOf('#__VIEWSTATE'),
      __VIEWSTATEGENERATOR: valueOf('#__VIEWSTATEGENERATOR'),
      __EVENTVALIDATION: valueOf('#__EVENTVALIDATION'),
    };
  }

  /**
   * Maps every result row of `#gvHorarios` to a `CourseOffering`. Rows sharing
   * the same clave + sección are merged into a single offering.
   */
  parseHorariosTable(
    html: string,
    ultimaActualizacion: string,
  ): CourseOffering[] {
    const $ = load(html);
    const offerings = new Map<string, CourseOffering>();

    $(HORARIOS_TABLE_SELECTOR).each((_, element) => {
      const $row = $(element);
      const textOf = (selector: string): string =>
        $row.find(selector).first().text().trim();

      const clave = textOf('.c-clave');
      if (!clave) {
        return;
      }

      const seccion = textOf('.c-grupo');
      const tiempoBase = textOf('.c-horario .hh') || textOf('.c-horario');
      const horarios: CourseSession[] = [];

      DIAS.forEach((dia, index) => {
        const $cell = $row
          .children(`td:nth-child(${PRIMER_DIA + index})`)
          .first();
        const salon = $cell.find('.aula').first().text().trim();
        if (!salon) {
          return;
        }

        // A `.hh-exc` cell overrides the base time for that specific weekday.
        const excepcion = $cell.find('.hh-exc').first().text().trim();
        const { horaInicio, horaFin } = this.splitTimeRange(
          excepcion || tiempoBase,
        );
        horarios.push({ dia, horaInicio, horaFin, salon });
      });

      const key = `${clave}::${seccion}`;
      const existing = offerings.get(key);
      if (!existing) {
        offerings.set(key, {
          materia: textOf('.c-materia'),
          profesor: textOf('.c-cat'),
          clave,
          seccion,
          horarios,
          // The source grid does not expose credits.
          creditos: null,
          ultimaActualizacion,
        });
        return;
      }

      for (const horario of horarios) {
        if (
          !existing.horarios.some((item) => this.sameSession(item, horario))
        ) {
          existing.horarios.push(horario);
        }
      }
    });

    return [...offerings.values()];
  }

  /** Splits an `HH:MM-HH:MM` range into start and end times. */
  private splitTimeRange(value: string): {
    horaInicio: string;
    horaFin: string;
  } {
    const match = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/.exec(
      value.trim(),
    );
    return match
      ? { horaInicio: match[1], horaFin: match[2] }
      : { horaInicio: '', horaFin: '' };
  }

  private sameSession(a: CourseSession, b: CourseSession): boolean {
    return (
      a.dia === b.dia &&
      a.horaInicio === b.horaInicio &&
      a.horaFin === b.horaFin &&
      a.salon === b.salon
    );
  }
}

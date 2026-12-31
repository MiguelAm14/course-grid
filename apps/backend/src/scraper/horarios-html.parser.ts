import { Injectable } from '@nestjs/common';
import { load } from 'cheerio';
import type {
  CourseOffering,
  CourseSession,
  DiaSemana,
} from '@course-grid/shared';
import { HORARIOS_ROW_SELECTOR } from './constants.js';

/** A career listed in the portal's `<select id="plan">`. */
export interface PortalPlanOption {
  code: string;
  name: string;
}

/** Weekday of each `td.c-dia` cell, in column order. */
const DIAS: readonly DiaSemana[] = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
];

const TIME_RANGE = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/;

/** Pure HTML-to-model transformation. Holds no state and performs no I/O. */
@Injectable()
export class HorariosHtmlParser {
  /**
   * Reads the careers of `select#plan`: the option value is the code (case is
   * kept) and the text is the name, without the «(code)» the portal appends. Empty values are skipped and a repeated
   * code keeps its first option. A page without the select gives `[]`.
   */
  parsePlanOptions(html: string): PortalPlanOption[] {
    const $ = load(html);
    const plans = new Map<string, PortalPlanOption>();

    $('select#plan option[value]').each((_, element) => {
      const code = ($(element).attr('value') ?? '').trim();
      // The portal writes the code at the end of the text: «INGENIERIA … (2)».
      const name = $(element)
        .text()
        .trim()
        .replace(/\s*\(\s*[^()]*\s*\)$/, '')
        .trim();

      if (code && !plans.has(code)) {
        plans.set(code, { code, name });
      }
    });

    return [...plans.values()];
  }

  /**
   * Maps every row of `#tablaHorarios` to a `CourseOffering`. Rows sharing
   * the same clave + sección are merged into a single offering.
   */
  parseHorariosTable(
    html: string,
    ultimaActualizacion: string,
  ): CourseOffering[] {
    const $ = load(html);
    const offerings = new Map<string, CourseOffering>();

    $(HORARIOS_ROW_SELECTOR).each((_, element) => {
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

      $row.children('td.c-dia').each((index, cell) => {
        const $cell = $(cell);
        const dia = DIAS[index];
        const salon = $cell.find('.aula').first().text().trim();
        if (!dia || !salon) {
          return;
        }

        // A `.hh-exc` cell overrides the base time for that specific weekday.
        const excepcion = $cell.find('.hh-exc').first().text().trim();
        horarios.push({
          dia,
          ...this.splitTimeRange(excepcion || tiempoBase),
          salon,
        });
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
    const match = TIME_RANGE.exec(value.trim());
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

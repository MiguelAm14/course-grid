import type { DiaSemana } from '@course-grid/shared';
import { vi } from 'vitest';

export interface PortalClientDouble {
  getHtml: ReturnType<typeof vi.fn>;
}

/** Fake `PortalClient` that never touches the real portal. */
export function createPortalClientDouble(html: string): PortalClientDouble {
  return { getHtml: vi.fn().mockResolvedValue(html) };
}

export interface PortalRowSession {
  dia: DiaSemana;
  inicio: string;
  fin: string;
  salon: string;
}

export interface PortalRow {
  clave: string;
  seccion: string;
  materia: string;
  profesor: string;
  sessions: PortalRowSession[];
}

const DAY_INDEX: Record<DiaSemana, number> = {
  Lunes: 0,
  Martes: 1,
  Miércoles: 2,
  Jueves: 3,
  Viernes: 4,
};

/**
 * Builds a results grid with arbitrary subject/professor names. Useful to keep
 * e2e tests isolated from real catalog data.
 */
export function buildPortalResultsHtml(rows: readonly PortalRow[]): string {
  const body = rows
    .map((row) => {
      const cells = Array.from(
        { length: 5 },
        () => '<td class="c-dia"><span class="libre">·</span></td>',
      );

      for (const session of row.sessions) {
        cells[DAY_INDEX[session.dia]] =
          `<td class="c-dia"><span class="aula">${session.salon}</span>` +
          `<span class="hh-exc">${session.inicio}-${session.fin}</span></td>`;
      }

      return [
        '<tr>',
        `<td class="c-clave">${row.clave}</td>`,
        `<td class="c-grupo">${row.seccion}</td>`,
        `<td class="c-materia">${row.materia}</td>`,
        '<td class="c-horario"><span class="hh">00:00-00:00</span></td>',
        ...cells,
        `<td class="c-cat">${row.profesor}</td>`,
        '</tr>',
      ].join('');
    })
    .join('');

  return (
    '<html><body><table id="tablaHorarios"><tbody>' +
    `${body}</tbody></table></body></html>`
  );
}

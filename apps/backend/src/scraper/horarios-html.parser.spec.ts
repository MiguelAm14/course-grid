import { describe, expect, it } from 'vitest';
import { HorariosHtmlParser } from './horarios-html.parser.js';

const RESULTS_HTML = `
<!DOCTYPE html>
<html>
  <body>
    <table id="tablaHorarios">
      <tbody>
        <tr>
          <td class="c-clave">MAT101</td>
          <td class="c-grupo">1A</td>
          <td class="c-materia">Cálculo Diferencial</td>
          <td class="c-horario"><span class="hh">07:00-08:00</span></td>
          <td class="c-dia"><span class="aula">A-101</span></td>
          <td class="c-dia"><span class="aula">A-101</span></td>
          <td class="c-dia"><span class="aula">A-101</span><span class="hh-exc">09:00-10:00</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="aula">A-101</span></td>
          <td class="c-cat">Juan Pérez</td>
          <td class="c-num"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
        </tr>
        <tr>
          <td class="c-clave">MAT101</td>
          <td class="c-grupo">1A</td>
          <td class="c-materia">Cálculo Diferencial</td>
          <td class="c-horario"><span class="hh">07:00-08:00</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="aula">A-102</span></td>
          <td class="c-cat">Juan Pérez</td>
          <td class="c-num"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
        </tr>
        <tr>
          <td class="c-clave">FIS201</td>
          <td class="c-grupo">2B</td>
          <td class="c-materia">Física General</td>
          <td class="c-horario"><span class="hh">10:00-11:00</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="aula">LAB-1</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-cat">Ana Gómez</td>
          <td class="c-num"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
          <td class="c-prerreq"><span class="libre">·</span></td>
        </tr>
      </tbody>
    </table>
  </body>
</html>
`;

/**
 * Two rows copied from the portal's markup (thead, whitespace, prerequisite
 * chips and the `title` on `.hh-exc`), with invented names and rooms.
 */
const PORTAL_PAGE_HTML = `
<main class="wrap">
  <table id="tablaHorarios" class="h-tabla">
    <thead>
    <tr>
      <th scope="col" class="c-clave">Clave</th>
      <th scope="col" class="c-grupo">Grupo</th>
      <th scope="col" class="c-materia">Materia</th>
      <th scope="col" class="c-horario">Horario</th>
      <th scope="col" class="c-dia" title="Lunes">L</th>
      <th scope="col" class="c-dia" title="Martes">M</th>
      <th scope="col" class="c-dia" title="Miércoles">I</th>
      <th scope="col" class="c-dia" title="Jueves">J</th>
      <th scope="col" class="c-dia" title="Viernes">V</th>
      <th scope="col" class="c-cat">Catedrático</th>
      <th scope="col" class="c-num">% Req.</th>
      <th scope="col" class="c-prerreq">Requisitos</th>
      <th scope="col" class="c-prerreq">Correq.</th>
    </tr>
    </thead>
    <tbody>
      <tr>
        <td class="c-clave">E18</td>
        <td class="c-grupo">A</td>
        <td class="c-materia">REDES DE PRUEBA</td>
        <td class="c-horario">
          <span class="hh">13:00-14:00</span>            </td>
        <td class="c-dia">
            <span class="aula">AA3</span>          </td>
        <td class="c-dia">
            <span class="aula">AA3</span>          </td>
        <td class="c-dia">
            <span class="aula">AA3</span>
            <span class="hh-exc" title="Horario distinto al del resto de la semana">16:00-18:00</span>
          </td>
        <td class="c-dia">
            <span class="aula">AA3</span>          </td>
        <td class="c-dia">
            <span class="libre">·</span>
          </td>
        <td class="c-cat">DOCENTE UNO</td>
        <td class="c-num">
          <span class="pct">60%</span>            </td>
        <td class="c-prerreq">
          <span class="chip">E17</span>            </td>
        <td class="c-prerreq">
          <span class="libre">·</span>            </td>
      </tr>
      <tr>
        <td class="c-clave">E12</td>
        <td class="c-grupo">B</td>
        <td class="c-materia">ALGEBRA DE PRUEBA</td>
        <td class="c-horario">
          <span class="hh">09:00-10:00</span>            </td>
        <td class="c-dia">
            <span class="libre">·</span>
          </td>
        <td class="c-dia">
            <span class="aula">CB3</span>          </td>
        <td class="c-dia">
            <span class="libre">·</span>
          </td>
        <td class="c-dia">
            <span class="aula">CB3</span>          </td>
        <td class="c-dia">
            <span class="libre">·</span>
          </td>
        <td class="c-cat">DOCENTE DOS</td>
        <td class="c-num">
          <span class="libre">·</span>            </td>
        <td class="c-prerreq">
          <span class="libre">·</span>            </td>
        <td class="c-prerreq">
          <span class="libre">·</span>            </td>
      </tr>
    </tbody>
  </table>
</main>
`;

const ULTIMA_ACTUALIZACION = '2026-10-17T12:00:00.000Z';

describe('HorariosHtmlParser', () => {
  const parser = new HorariosHtmlParser();

  describe('parseHorariosTable', () => {
    it('maps each group to the expected offering contract', () => {
      const offerings = parser.parseHorariosTable(
        RESULTS_HTML,
        ULTIMA_ACTUALIZACION,
      );

      expect(offerings).toHaveLength(2);
      expect(offerings[0]).toEqual({
        materia: 'Cálculo Diferencial',
        profesor: 'Juan Pérez',
        clave: 'MAT101',
        seccion: '1A',
        horarios: [
          {
            dia: 'Lunes',
            horaInicio: '07:00',
            horaFin: '08:00',
            salon: 'A-101',
          },
          {
            dia: 'Martes',
            horaInicio: '07:00',
            horaFin: '08:00',
            salon: 'A-101',
          },
          {
            dia: 'Miércoles',
            horaInicio: '09:00',
            horaFin: '10:00',
            salon: 'A-101',
          },
          {
            dia: 'Viernes',
            horaInicio: '07:00',
            horaFin: '08:00',
            salon: 'A-101',
          },
          {
            dia: 'Viernes',
            horaInicio: '07:00',
            horaFin: '08:00',
            salon: 'A-102',
          },
        ],
        creditos: null,
        ultimaActualizacion: ULTIMA_ACTUALIZACION,
      });
    });

    it('merges repeated rows with the same clave and sección', () => {
      const offerings = parser.parseHorariosTable(
        RESULTS_HTML,
        ULTIMA_ACTUALIZACION,
      );

      expect(offerings.filter((item) => item.clave === 'MAT101')).toHaveLength(
        1,
      );
    });

    it('extracts a single session for a one-day course', () => {
      const offerings = parser.parseHorariosTable(
        RESULTS_HTML,
        ULTIMA_ACTUALIZACION,
      );

      expect(offerings[1]).toMatchObject({
        materia: 'Física General',
        profesor: 'Ana Gómez',
        clave: 'FIS201',
        seccion: '2B',
        horarios: [
          {
            dia: 'Jueves',
            horaInicio: '10:00',
            horaFin: '11:00',
            salon: 'LAB-1',
          },
        ],
      });
    });

    it('reads the portal markup, including per-day time exceptions', () => {
      const offerings = parser.parseHorariosTable(
        PORTAL_PAGE_HTML,
        ULTIMA_ACTUALIZACION,
      );

      expect(offerings).toEqual([
        {
          materia: 'REDES DE PRUEBA',
          profesor: 'DOCENTE UNO',
          clave: 'E18',
          seccion: 'A',
          horarios: [
            {
              dia: 'Lunes',
              horaInicio: '13:00',
              horaFin: '14:00',
              salon: 'AA3',
            },
            {
              dia: 'Martes',
              horaInicio: '13:00',
              horaFin: '14:00',
              salon: 'AA3',
            },
            {
              dia: 'Miércoles',
              horaInicio: '16:00',
              horaFin: '18:00',
              salon: 'AA3',
            },
            {
              dia: 'Jueves',
              horaInicio: '13:00',
              horaFin: '14:00',
              salon: 'AA3',
            },
          ],
          creditos: null,
          ultimaActualizacion: ULTIMA_ACTUALIZACION,
        },
        {
          materia: 'ALGEBRA DE PRUEBA',
          profesor: 'DOCENTE DOS',
          clave: 'E12',
          seccion: 'B',
          horarios: [
            {
              dia: 'Martes',
              horaInicio: '09:00',
              horaFin: '10:00',
              salon: 'CB3',
            },
            {
              dia: 'Jueves',
              horaInicio: '09:00',
              horaFin: '10:00',
              salon: 'CB3',
            },
          ],
          creditos: null,
          ultimaActualizacion: ULTIMA_ACTUALIZACION,
        },
      ]);
    });

    it('returns an empty array when the grid is absent', () => {
      expect(
        parser.parseHorariosTable('<html></html>', ULTIMA_ACTUALIZACION),
      ).toEqual([]);
    });
  });

  describe('parsePlanOptions', () => {
    const SELECT_HTML = `
      <select id="plan">
        <option value="">Elige una carrera</option>
        <option value="3">INGENIERIA ELECTRICA</option>
        <option value="Z"> INGENIERIA EN GESTION EMPRESARIAL </option>
        <option value="a">INGENIERIA EN SEMICONDUCTORES</option>
        <option value="1">INGENIERIA EN SISTEMAS COMPUTACIONALES</option>
        <option value="1">REPETIDA</option>
        <option value="A">OTRA</option>
      </select>`;

    it('lists the careers in page order with trimmed names', () => {
      expect(parser.parsePlanOptions(SELECT_HTML)).toEqual([
        { code: '3', name: 'INGENIERIA ELECTRICA' },
        { code: 'Z', name: 'INGENIERIA EN GESTION EMPRESARIAL' },
        { code: 'a', name: 'INGENIERIA EN SEMICONDUCTORES' },
        { code: '1', name: 'INGENIERIA EN SISTEMAS COMPUTACIONALES' },
        { code: 'A', name: 'OTRA' },
      ]);
    });

    it('drops the (code) the portal appends to the name', () => {
      expect(
        parser.parsePlanOptions(
          '<select id="plan"><option value="2">INGENIERIA INDUSTRIAL (2)</option>' +
            '<option value="a">INGENIERIA EN SEMICONDUCTORES (a)</option></select>',
        ),
      ).toEqual([
        { code: '2', name: 'INGENIERIA INDUSTRIAL' },
        { code: 'a', name: 'INGENIERIA EN SEMICONDUCTORES' },
      ]);
    });

    it('returns an empty list when the select is missing', () => {
      expect(parser.parsePlanOptions('<html></html>')).toEqual([]);
    });
  });
});

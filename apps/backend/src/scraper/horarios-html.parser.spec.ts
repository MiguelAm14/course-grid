import { describe, expect, it } from 'vitest';
import { HorariosHtmlParser } from './horarios-html.parser.js';

const FORM_HTML = `
<!DOCTYPE html>
<html>
  <body>
    <form id="form1">
      <input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="VIEWSTATE-123" />
      <input type="hidden" name="__VIEWSTATEGENERATOR" id="__VIEWSTATEGENERATOR" value="GEN-456" />
      <input type="hidden" name="__EVENTVALIDATION" id="__EVENTVALIDATION" value="EVENT-789" />
    </form>
  </body>
</html>
`;

const RESULTS_HTML = `
<!DOCTYPE html>
<html>
  <body>
    <table id="gvHorarios">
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

const ULTIMA_ACTUALIZACION = '2026-10-17T12:00:00.000Z';

describe('HorariosHtmlParser', () => {
  const parser = new HorariosHtmlParser();

  describe('extractHiddenTokens', () => {
    it('extracts the three ASP.NET security fields', () => {
      expect(parser.extractHiddenTokens(FORM_HTML)).toEqual({
        __VIEWSTATE: 'VIEWSTATE-123',
        __VIEWSTATEGENERATOR: 'GEN-456',
        __EVENTVALIDATION: 'EVENT-789',
      });
    });

    it('falls back to empty strings when a field is missing', () => {
      expect(parser.extractHiddenTokens('<html></html>')).toEqual({
        __VIEWSTATE: '',
        __VIEWSTATEGENERATOR: '',
        __EVENTVALIDATION: '',
      });
    });
  });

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

    it('returns an empty array when the grid is absent', () => {
      expect(
        parser.parseHorariosTable('<html></html>', ULTIMA_ACTUALIZACION),
      ).toEqual([]);
    });
  });
});

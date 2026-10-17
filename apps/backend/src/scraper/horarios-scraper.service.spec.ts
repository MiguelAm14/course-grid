import { BadRequestException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AspNetFormClient } from './aspnet-form.client.js';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { HorariosScraperService } from './horarios-scraper.service.js';

const FORM_HTML = `
<html><body><form>
  <input type="hidden" id="__VIEWSTATE" value="VS" />
  <input type="hidden" id="__VIEWSTATEGENERATOR" value="VG" />
  <input type="hidden" id="__EVENTVALIDATION" value="EV" />
</form></body></html>
`;

const RESULTS_HTML = `
<html><body><table id="gvHorarios"><tbody>
  <tr>
    <td class="c-clave">MAT101</td>
    <td class="c-grupo">1A</td>
    <td class="c-materia">Cálculo</td>
    <td class="c-horario"><span class="hh">07:00-08:00</span></td>
    <td class="c-dia"><span class="aula">A-101</span></td>
    <td class="c-dia"><span class="libre">·</span></td>
    <td class="c-dia"><span class="libre">·</span></td>
    <td class="c-dia"><span class="libre">·</span></td>
    <td class="c-dia"><span class="libre">·</span></td>
    <td class="c-cat">Juan Pérez</td>
  </tr>
</tbody></table></body></html>
`;

describe('HorariosScraperService', () => {
  let service: HorariosScraperService;
  const client = {
    get: vi.fn(),
    postForm: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    client.get.mockResolvedValue({ html: FORM_HTML, cookies: new Map() });
    client.postForm.mockResolvedValue({
      html: RESULTS_HTML,
      cookies: new Map(),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HorariosScraperService,
        HorariosHtmlParser,
        { provide: AspNetFormClient, useValue: client },
      ],
    }).compile();

    service = module.get(HorariosScraperService);
  });

  it('runs the GET -> tokens -> POST -> parse flow', async () => {
    const rows = await service.consultar({ ddlPlan: 'a' });

    expect(client.get).toHaveBeenCalledTimes(1);
    expect(client.postForm).toHaveBeenCalledTimes(1);

    const [, payload] = client.postForm.mock.calls[0];
    expect(payload).toMatchObject({
      __VIEWSTATE: 'VS',
      __VIEWSTATEGENERATOR: 'VG',
      __EVENTVALIDATION: 'EV',
      ddlPlan: 'a',
      btnConsultar: 'Consultar',
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].clave).toBe('MAT101');
    expect(rows[0].horarios).toEqual([
      { dia: 'Lunes', horaInicio: '07:00', horaFin: '08:00', salon: 'A-101' },
    ]);
    expect(rows[0].creditos).toBeNull();
    expect(rows[0].ultimaActualizacion).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it('reuses the same cookie jar between GET and POST', async () => {
    await service.consultar({ ddlPlan: 'b' });

    const getJar = client.get.mock.calls[0][1];
    const postJar = client.postForm.mock.calls[0][2];
    expect(getJar).toBe(postJar);
  });

  it('always sends the fixed submit button value', async () => {
    await service.consultar({ ddlPlan: 'a', btnConsultar: 'Buscar' });

    const [, payload] = client.postForm.mock.calls[0];
    expect(payload.btnConsultar).toBe('Consultar');
  });

  it('rejects when ddlPlan is missing', async () => {
    await expect(service.consultar({})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(client.get).not.toHaveBeenCalled();
  });
});

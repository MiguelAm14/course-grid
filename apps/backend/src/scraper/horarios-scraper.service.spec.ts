import { Test, type TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HorariosHtmlParser } from './horarios-html.parser.js';
import { HorariosScraperService, planUrl } from './horarios-scraper.service.js';
import { PortalClient } from './portal.client.js';

const RESULTS_HTML = `
<html><body><table id="tablaHorarios"><tbody>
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

describe('planUrl', () => {
  it('puts the plan code in the query string', () => {
    expect(planUrl('1')).toBe(
      'https://apps3.itlalaguna.edu.mx/horarios/?plan=1',
    );
  });

  it('encodes codes with reserved characters', () => {
    expect(planUrl('a&b')).toBe(
      'https://apps3.itlalaguna.edu.mx/horarios/?plan=a%26b',
    );
  });
});

describe('HorariosScraperService', () => {
  let service: HorariosScraperService;
  const client = { getHtml: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    client.getHtml.mockResolvedValue(RESULTS_HTML);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HorariosScraperService,
        HorariosHtmlParser,
        { provide: PortalClient, useValue: client },
      ],
    }).compile();

    service = module.get(HorariosScraperService);
  });

  it('downloads the plan page once and parses its groups', async () => {
    const { offerings: rows, plans } = await service.fetchPage('a');
    expect(plans).toEqual([]);

    expect(client.getHtml).toHaveBeenCalledTimes(1);
    expect(client.getHtml).toHaveBeenCalledWith(planUrl('a'));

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

  it('propagates portal failures', async () => {
    client.getHtml.mockRejectedValueOnce(new Error('HTTP 503'));

    await expect(service.fetchPage('a')).rejects.toThrow('HTTP 503');
  });
});

import { describe, expect, it } from 'vitest';
import { formatPlanName, shortPlanName } from './plan-names';

const PORTAL: Array<[string, string, string, string]> = [
  ['3', 'INGENIERIA ELECTRICA', 'Ingeniería Eléctrica', 'Eléctrica'],
  ['6', 'INGENIERIA ELECTRONICA', 'Ingeniería Electrónica', 'Electrónica'],
  [
    '9',
    'INGENIERIA EN ENERGIAS RENOVABLES',
    'Ingeniería en Energías Renovables',
    'Energías Renovables',
  ],
  [
    'Z',
    'INGENIERIA EN GESTION EMPRESARIAL',
    'Ingeniería en Gestión Empresarial',
    'Gestión Empresarial',
  ],
  [
    'a',
    'INGENIERIA EN SEMICONDUCTORES',
    'Ingeniería en Semiconductores',
    'Semiconductores',
  ],
  [
    '1',
    'INGENIERIA EN SISTEMAS COMPUTACIONALES',
    'Ingeniería en Sistemas Computacionales',
    'Sistemas',
  ],
  ['2', 'INGENIERIA INDUSTRIAL', 'Ingeniería Industrial', 'Industrial'],
  ['4', 'INGENIERIA MECANICA', 'Ingeniería Mecánica', 'Mecánica'],
  ['8', 'INGENIERIA MECATRONICA', 'Ingeniería Mecatrónica', 'Mecatrónica'],
  ['5', 'INGENIERIA QUIMICA', 'Ingeniería Química', 'Química'],
  [
    '7',
    'LICENCIATURA EN ADMINISTRACION',
    'Licenciatura en Administración',
    'Administración',
  ],
];

describe('plan names', () => {
  it.each(PORTAL)('formats the portal name of %s', (code, name, full, short) => {
    expect(formatPlanName(name, code)).toBe(full);
    expect(shortPlanName(name, code)).toBe(short);
  });

  it('only capitalizes a word it does not know', () => {
    expect(formatPlanName('INGENIERIA EN ROBOTICA', 'R')).toBe(
      'Ingeniería en Robotica',
    );
    expect(shortPlanName('INGENIERIA EN ROBOTICA', 'R')).toBe('Robotica');
  });

  it('ignores the (code) the portal used to append', () => {
    expect(formatPlanName('INGENIERIA INDUSTRIAL (2)', '2')).toBe(
      'Ingeniería Industrial',
    );
    expect(shortPlanName('INGENIERIA EN SEMICONDUCTORES (a)', 'a')).toBe(
      'Semiconductores',
    );
  });

  it('shows «Carrera <clave>» while the name is unknown', () => {
    expect(formatPlanName(null, 'X')).toBe('Carrera X');
    expect(shortPlanName(null, 'X')).toBe('Carrera X');
    expect(formatPlanName('   ', 'X')).toBe('Carrera X');
  });
});

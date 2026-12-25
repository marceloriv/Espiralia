import { describe, it, expect } from 'vitest';
import { addDaysToDateStr, defaultEndTime, isoWeekKey, isoWeekNumber, isoWeekOffset, parseIsoWeekMonday, parseLocalDate, semesterLabel, toLocalDateStr, toLocalTimeStr } from '../utils/localDate';
import { blockWeekKey } from '../services/storage';
import type { PlannerBlock } from '../types';

// Técnica: valores límite en el cambio de año ISO (el año de la clave es el del jueves).
describe('isoWeekKey', () => {
  it.each([
    [new Date(2026, 10, 4), '2026-W45'],
    [new Date(2026, 10, 9), '2026-W46'],
    [new Date(2027, 0, 1), '2026-W53'],
    [new Date(2024, 11, 30), '2025-W01'],
  ])('%s cae en %s', (fecha, clave) => {
    expect(isoWeekKey(fecha)).toBe(clave);
  });
});

describe('semesterLabel', () => {
  it.each([
    [new Date(2026, 5, 30), '2026-I'],
    [new Date(2026, 6, 1), '2026-II'],
    [new Date(2026, 9, 22), '2026-II'],
  ])('%s es el semestre %s', (date, label) => {
    expect(semesterLabel(date)).toBe(label);
  });
});

// Técnica: valores límite en el borde de año (la semana ISO 1 puede empezar en diciembre y la 53 terminar en enero).
describe('isoWeekNumber', () => {
  it.each([
    [new Date(2026, 9, 22), 43],
    [new Date(2026, 11, 31), 53],
    [new Date(2027, 0, 1), 53],
    [new Date(2024, 11, 30), 1],
  ])('%s es la semana ISO %i', (date, week) => {
    expect(isoWeekNumber(date)).toBe(week);
  });
});

// Técnica: valores límite (bordes de día, mes, año, bisiesto y fin del día para horas).
describe('localDate', () => {
  it('usa el día local a las 23:59, no el día UTC', () => {
    expect(toLocalDateStr(new Date(2026, 9, 10, 23, 59))).toBe('2026-10-10');
  });

  it('cambia de día exactamente a las 00:00 locales', () => {
    expect(toLocalDateStr(new Date(2026, 9, 11, 0, 0))).toBe('2026-10-11');
  });

  it('formatea la hora local con ceros a la izquierda', () => {
    expect(toLocalTimeStr(new Date(2026, 9, 10, 9, 5))).toBe('09:05');
  });

  it.each([
    ['2026-10-31', 1, '2026-11-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-10-01', -1, '2026-09-30'],
  ])('addDaysToDateStr(%s, %i) = %s', (date, days, expected) => {
    expect(addDaysToDateStr(date, days)).toBe(expected);
  });

  it.each([
    ['09:30', '10:30'],
    ['22:59', '23:59'],
    ['23:00', '23:59'],
    ['23:30', '23:59'],
  ])('defaultEndTime(%s) = %s', (start, expected) => {
    expect(defaultEndTime(start)).toBe(expected);
  });
});

// Técnica: partición de equivalencia (fechas reales vs imposibles o formato inválido).
describe('parseLocalDate', () => {
  it('acepta fecha local válida', () => {
    const dt = parseLocalDate('2028-02-29');
    expect(dt).not.toBeNull();
    expect(dt?.getFullYear()).toBe(2028);
    expect(dt?.getMonth()).toBe(1);
    expect(dt?.getDate()).toBe(29);
  });

  it.each(['', '2026-02-29', '2026-02-30', '2026-00-10', '2026-13-01', '2026/10/10', 'invalid'])(
    'rechaza fecha inválida %s',
    (raw) => {
      expect(parseLocalDate(raw)).toBeNull();
    },
  );
});

// Técnica: valores límite y corrupción en claves ISO (W00, W53 inexistente, W99, salto de año y DST).
describe('isoWeekOffset y blockWeekKey', () => {
  it('calcula offset de semanas ISO sin desfase por cruce de año ni DST', () => {
    const base = new Date(2026, 2, 11); // Marzo (cruce DST en varias zonas)
    expect(isoWeekOffset(base, '2026-W11')).toBe(0);
    expect(isoWeekOffset(base, '2026-W12')).toBe(1);
    expect(isoWeekOffset(base, '2026-W10')).toBe(-1);
    expect(isoWeekOffset(new Date(2026, 11, 28), '2027-W01')).toBe(1);
  });

  it.each(['', '2026-W00', '2026-W99', '2025-W53', 'malformado'])(
    'devuelve 0 en isoWeekOffset y null en parseIsoWeekMonday para %s',
    (badKey) => {
      expect(parseIsoWeekMonday(badKey)).toBeNull();
      expect(isoWeekOffset(new Date(2026, 9, 10), badKey)).toBe(0);
    },
  );

  it('blockWeekKey usa hoy como respaldo ante weekKey ausente o corrupto', () => {
    const hoy = new Date(2026, 9, 22); // 2026-W43
    const baseBlock: PlannerBlock = {
      id: 'b1',
      profileId: 'p1',
      period: 'semanal',
      timeSlot: 'mañana',
      title: 'Bloque',
      priority: 'media',
      completed: false,
    };
    expect(blockWeekKey(baseBlock, hoy)).toBe('2026-W43');
    expect(blockWeekKey({ ...baseBlock, weekKey: '2025-W53' }, hoy)).toBe('2026-W43');
    expect(blockWeekKey({ ...baseBlock, weekKey: '2026-W10' }, hoy)).toBe('2026-W10');
  });
});

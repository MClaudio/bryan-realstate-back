jest.mock('./agent-tools.service', () => ({ AgentToolsService: class {} }));

import { withinVisitHours } from './agent-calendar.service';

describe('withinVisitHours (agendar_visita solo dentro del horario de visitas)', () => {
  const rules = {
    hours: { '1': [['09:00', '17:00']], '6': [['09:00', '13:00']] } as Record<string, [string, string][]>,
    nonWorking: new Set(['2026-12-25']),
  };
  const dur = 40 * 60000;
  // Hora de Ecuador (UTC-5) → instante UTC
  const ec = (iso: string) => Date.parse(`${iso}-05:00`);

  it('lunes 30-nov 09:00: dentro del horario', () => {
    expect(withinVisitHours(ec('2026-11-30T09:00:00'), dur, rules)).toBe(true);
  });

  it('domingo 29-nov 09:00 ("mañana a las 9"): sin horario ese día', () => {
    expect(withinVisitHours(ec('2026-11-29T09:00:00'), dur, rules)).toBe(false);
  });

  it('la visita debe terminar dentro del horario', () => {
    expect(withinVisitHours(ec('2026-11-28T12:30:00'), dur, rules)).toBe(false); // sábado hasta 13:00
    expect(withinVisitHours(ec('2026-11-28T12:20:00'), dur, rules)).toBe(true);
  });

  it('antes de abrir o en un día no laborable: no', () => {
    expect(withinVisitHours(ec('2026-11-30T08:30:00'), dur, rules)).toBe(false);
    expect(withinVisitHours(ec('2026-12-25T10:00:00'), dur, { ...rules, hours: { '5': [['09:00', '17:00']] } })).toBe(false);
  });
});

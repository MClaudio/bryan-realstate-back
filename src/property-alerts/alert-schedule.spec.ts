import { clientAllows, nextAllowedSlot } from './alert-schedule';

// Fechas en hora de Ecuador (UTC-5). 2026-11-09 es lunes; 2026-11-14 sábado; 2026-11-15 domingo.
const ec = (s: string) => new Date(`${s}-05:00`);

describe('nextAllowedSlot (horario de envío de avisos)', () => {
  it('dentro de horario: se envía de inmediato', () => {
    expect(nextAllowedSlot(ec('2026-11-09T10:07:00'), {})).toEqual(ec('2026-11-09T10:07:00'));
  });

  it('publicada de noche (22:30): sale al día siguiente a las 9:00', () => {
    expect(nextAllowedSlot(ec('2026-11-09T22:30:00'), {})).toEqual(ec('2026-11-10T09:00:00'));
  });

  it('sábado después de las 14:00: pasa al lunes (domingo no se envía)', () => {
    expect(nextAllowedSlot(ec('2026-11-14T15:00:00'), {})).toEqual(ec('2026-11-16T09:00:00'));
  });

  it('salta los feriados', () => {
    expect(nextAllowedSlot(ec('2026-11-09T22:00:00'), { nonWorkingDays: ['2026-11-10'] })).toEqual(ec('2026-11-11T09:00:00'));
  });

  it('cliente "solo fines de semana": el aviso del martes sale el sábado a las 9:00', () => {
    expect(nextAllowedSlot(ec('2026-11-10T15:00:00'), { prefs: { allowed_days: [6, 7] } })).toEqual(ec('2026-11-14T09:00:00'));
  });

  it('cliente que no quiere contacto en la tarde entre semana: el aviso de las 15:00 sale al día siguiente a las 9:00', () => {
    const prefs = { no_contact_windows: [{ days: [1, 2, 3, 4, 5], from: '12:00', to: '19:00' }] };
    expect(nextAllowedSlot(ec('2026-11-10T15:00:00'), { prefs })).toEqual(ec('2026-11-11T09:00:00'));
  });

  it('cliente de viaje: espera a la fecha indicada', () => {
    expect(nextAllowedSlot(ec('2026-11-10T10:00:00'), { prefs: { no_contact_until: '2026-11-12' } })).toEqual(ec('2026-11-12T09:00:00'));
  });

  it('usa el horario configurado si existe', () => {
    const sendHours = { '1': [['14:00', '16:00']] as [string, string][] };
    expect(nextAllowedSlot(ec('2026-11-09T10:00:00'), { sendHours })).toEqual(ec('2026-11-09T14:00:00'));
  });
});

describe('clientAllows', () => {
  it('sin preferencias, siempre', () => {
    expect(clientAllows(ec('2026-11-15T23:00:00'), null)).toBe(true);
  });
});

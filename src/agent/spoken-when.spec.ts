import { spokenSchedule, spokenWhen } from './spoken-when';

// Hora de Ecuador (UTC-5) → instante
const ec = (iso: string) => new Date(`${iso}-05:00`);

describe('spokenSchedule: un día por línea, con sus horas juntas', () => {
  // Martes 29 de diciembre de 2026, 13:49 (conversación real).
  const now = ec('2026-12-29T13:49:00');
  const say = (...at: string[]) => spokenSchedule(at.map(ec), now);

  it('no repite el día cuando tiene más de un horario', () => {
    expect(
      say('2026-12-29T16:00:00', '2026-12-30T09:00:00', '2026-12-30T11:30:00'),
    ).toEqual([
      'hoy a las 04:00 p. m.',
      'mañana a las 09:00 a. m. o a las 11:30 a. m.',
    ]);
  });

  it('con tres horas el mismo día, y con la una de la tarde', () => {
    expect(
      say('2026-12-31T09:00:00', '2026-12-31T11:00:00', '2026-12-31T13:00:00'),
    ).toEqual([
      'este jueves a las 09:00 a. m., a las 11:00 a. m. o a la 01:00 p. m.',
    ]);
  });

  it('sin horarios no hay líneas', () => {
    expect(say()).toEqual([]);
  });
});

describe('spokenWhen: día y hora como los diría una persona', () => {
  // Jueves 24 de diciembre de 2026, 15:47 (conversación real).
  const now = ec('2026-12-24T15:47:00');

  it.each([
    ['2026-12-24T17:00:00', 'hoy a las 05:00 p. m.'],
    ['2026-12-25T09:00:00', 'mañana a las 09:00 a. m.'],
    ['2026-12-25T11:30:00', 'mañana a las 11:30 a. m.'],
    ['2026-12-26T09:00:00', 'este sábado a las 09:00 a. m.'],
    ['2026-12-27T13:00:00', 'este domingo a la 01:00 p. m.'],
    ['2026-12-28T09:00:00', 'la próxima semana el día lunes a las 09:00 a. m.'],
    ['2027-01-03T12:00:00', 'la próxima semana el día domingo a las 12:00 p. m.'],
    ['2027-01-04T09:00:00', 'el lunes 4 de enero a las 09:00 a. m.'],
  ])('%s → %s', (at, expected) => {
    expect(spokenWhen(ec(at), now)).toBe(expected);
  });

  it('cuenta los días en hora de Ecuador, no en UTC', () => {
    // 23:30 en Ecuador ya es el día siguiente en UTC.
    expect(spokenWhen(ec('2026-12-25T09:00:00'), ec('2026-12-24T23:30:00'))).toBe('mañana a las 09:00 a. m.');
    expect(spokenWhen(ec('2026-12-24T20:00:00'), ec('2026-12-24T08:00:00'))).toBe('hoy a las 08:00 p. m.');
  });

  it('domingo: el lunes es "mañana" y el martes ya es de la próxima semana', () => {
    const sunday = ec('2026-12-27T10:00:00');
    expect(spokenWhen(ec('2026-12-28T09:00:00'), sunday)).toBe('mañana a las 09:00 a. m.');
    expect(spokenWhen(ec('2026-12-29T09:00:00'), sunday)).toBe('la próxima semana el día martes a las 09:00 a. m.');
  });

  it('una visita de un día ya pasado lleva la fecha', () => {
    expect(spokenWhen(ec('2026-12-23T09:00:00'), now)).toBe('el miércoles 23 de diciembre a las 09:00 a. m.');
  });
});

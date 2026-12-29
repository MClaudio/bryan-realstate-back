jest.mock('./agent-tools.service', () => ({ AgentToolsService: class {} }));

jest.mock('../google-calendar/google-calendar.service', () => ({
  GoogleCalendarService: class {},
}));
jest.mock('../google-calendar/appointment-google-sync.service', () => ({
  AppointmentGoogleSyncService: class {},
  googleErrorText: (e: unknown) => String(e),
}));

import {
  AgentCalendarService,
  parseVisitStart,
  withinVisitHours,
} from './agent-calendar.service';

describe('parseVisitStart: hora sin zona = hora de Ecuador', () => {
  it('"2026-11-30T10:30:00" (lo que mandó el agente el 29/11/2026) es 10:30 en Ecuador = 15:30 UTC', () => {
    expect(new Date(parseVisitStart('2026-11-30T10:30:00')).toISOString()).toBe(
      '2026-11-30T15:30:00.000Z',
    );
    expect(new Date(parseVisitStart('2026-11-30T10:30')).toISOString()).toBe(
      '2026-11-30T15:30:00.000Z',
    );
  });

  it('con zona se respeta: el inicio exacto de consultar_disponibilidad no cambia', () => {
    expect(
      new Date(parseVisitStart('2026-11-30T15:30:00.000Z')).toISOString(),
    ).toBe('2026-11-30T15:30:00.000Z');
    expect(
      new Date(parseVisitStart('2026-11-30T10:30:00-05:00')).toISOString(),
    ).toBe('2026-11-30T15:30:00.000Z');
  });

  it('basura: NaN (book responde horario_no_valido)', () => {
    expect(Number.isNaN(parseVisitStart('lunes 10:30'))).toBe(true);
    expect(Number.isNaN(parseVisitStart(undefined))).toBe(true);
  });
});

describe('AgentCalendarService.book: propiedad de la cita', () => {
  const claims = {
    sub: 'conversation' as const,
    lid: 'lead-1',
    cid: 'conv-1',
    iat: 0,
    exp: 0,
  };
  // Lunes 30-nov-2026 09:00 en Ecuador; "ahora" es el sábado 28 por la noche.
  const inicio = '2026-11-30T14:00:00.000Z';

  const make = (propiedadInteres: string | null) => {
    const tools = {
      bookingCheck: jest.fn(async () => ({
        listo: true,
        faltan: [],
        propiedad_interes: propiedadInteres,
        reglas_agenda: {
          horario_visitas: null,
          duracion_min: 40,
          margen_min: 40,
          anticipacion_min_horas: 2,
          dias_no_laborables: [],
          restricciones_cliente: null,
        },
      })),
      propertyDetail: jest.fn(async (code: string) =>
        code === '01'
          ? { encontrada: true, codigo: '01' }
          : code === '02'
            ? { encontrada: true, estado: 'vendida', codigo: '02' }
            : { encontrada: false, nota: 'no' },
      ),
      registerAppointment: jest.fn(async () => ({
        ok: true,
        appointmentId: 'a1',
      })),
    };
    const prisma = { appointment: { findMany: jest.fn(async () => []) } };
    const calendar = { freeBusy: jest.fn(async () => []) };
    const sync = { sync: jest.fn(async () => undefined) };
    const service = new AgentCalendarService(
      tools as never,
      calendar as never,
      prisma as never,
      sync as never,
    );
    return { service, tools };
  };

  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-29T03:50:00Z'));
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it('el agente manda un código que no existe: vale la propiedad de interés del lead', async () => {
    const { service, tools } = make('01');
    const res = await service.book(claims, {
      inicio,
      codigo: 'Vicente Peña Reyes',
    });
    expect(res).toMatchObject({ ok: true, cita: { propiedad: '01' } });
    expect(tools.registerAppointment).toHaveBeenCalledWith(
      claims,
      expect.objectContaining({ propertyCode: '01' }),
    );
  });

  it('la confirmación dice el día como en una conversación', async () => {
    const { service } = make('01');
    // "Ahora" es sábado 28-nov: el lunes 30 es de la próxima semana.
    await expect(service.book(claims, { inicio })).resolves.toMatchObject({
      cita: { cuando: 'la próxima semana el día lunes a las 09:00 a. m.' },
    });
  });

  it('los horarios se ofrecen sin la fecha y conservan el inicio exacto', async () => {
    const { service } = make('01');
    const res = await service.availability(claims, '2026-11-30');
    expect(res.opciones[0]).toEqual({
      inicio,
      texto: 'la próxima semana el día lunes a las 09:00 a. m.',
    });
    expect(res.opciones).toHaveLength(3);
    for (const o of res.opciones) expect(o.texto).not.toMatch(/noviembre/);
    // Lo que se le escribe al cliente: el día una sola vez, con sus horas juntas.
    expect(res.horarios?.[0]).toMatch(
      /^la próxima semana el día lunes a las 09:00 a\. m\. o a las \d\d:\d\d a\. m\.$/,
    );
    expect(res.horarios).toHaveLength(2);
  });

  it('propiedad vendida: no se agenda, ni como "por confirmar"', async () => {
    const { service, tools } = make('02');
    await expect(service.book(claims, { inicio })).resolves.toMatchObject({
      ok: false,
      motivo: 'propiedad_no_disponible',
    });
    expect(tools.registerAppointment).not.toHaveBeenCalled();
    // Si pide otra que sí está disponible, vale esa.
    await expect(
      service.book(claims, { inicio, codigo: '01' }),
    ).resolves.toMatchObject({ ok: true, cita: { propiedad: '01' } });
  });

  it('sin código y sin propiedad de interés: queda por confirmar, sin inventar un código', async () => {
    const { service, tools } = make(null);
    const res = await service.book(claims, { inicio, codigo: 'COD-999' });
    expect(res).toMatchObject({
      ok: true,
      cita: { propiedad: 'por confirmar' },
    });
    expect(tools.registerAppointment).toHaveBeenCalledWith(
      claims,
      expect.objectContaining({ propertyCode: undefined }),
    );
  });
});

describe('withinVisitHours (agendar_visita solo dentro del horario de visitas)', () => {
  const rules = {
    hours: { '1': [['09:00', '17:00']], '6': [['09:00', '13:00']] } as Record<
      string,
      [string, string][]
    >,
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
    expect(
      withinVisitHours(ec('2026-12-25T10:00:00'), dur, {
        ...rules,
        hours: { '5': [['09:00', '17:00']] },
      }),
    ).toBe(false);
  });
});

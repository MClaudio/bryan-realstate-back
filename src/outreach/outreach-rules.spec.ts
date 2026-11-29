import { PropertyType } from '@prisma/client';
import { greetingName, interestLabel, reminderDecision, renderReminder, visitTarget, whenLabel } from './outreach-rules';

// Hora de Ecuador = UTC-5. Visita: jueves 12/11/2026 10:00 (15:00Z), agendada el lunes.
const ec = (iso: string) => new Date(`${iso}-05:00`);
const appt = { startsAt: ec('2026-11-12T10:00:00'), createdAt: ec('2026-11-09T12:00:00') };

describe('reminderDecision (cuándo toca cada recordatorio)', () => {
  it('24 h: espera hasta que se abre la ventana y envía el día anterior a la misma hora', () => {
    expect(reminderDecision(appt, '24h', ec('2026-11-11T09:30:00'))).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, '24h', ec('2026-11-11T10:00:00'))).toEqual({ action: 'send' });
  });

  it('2 h: a las 08:00 para una visita de las 10:00', () => {
    expect(reminderDecision(appt, '2h', ec('2026-11-12T06:30:00'))).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, '2h', ec('2026-11-12T08:00:00'))).toEqual({ action: 'send' });
  });

  it('no envía de madrugada: una visita a las 09:00 recibe el de 2 h a las 07:00', () => {
    const early = { ...appt, startsAt: ec('2026-11-12T09:00:00') };
    expect(reminderDecision(early, '2h', ec('2026-11-12T06:05:00'))).toEqual({ action: 'wait' });
    expect(reminderDecision(early, '2h', ec('2026-11-12T07:00:00'))).toEqual({ action: 'send' });
  });

  it('pasada la ventana se omite (no se manda tarde)', () => {
    expect(reminderDecision(appt, '2h', ec('2026-11-12T09:10:00'))).toEqual({ action: 'skip', reason: 'fuera_de_ventana' });
    expect(reminderDecision(appt, '24h', ec('2026-11-12T05:00:00'))).toEqual({ action: 'skip', reason: 'fuera_de_ventana' });
  });

  it('cita agendada con poca anticipación: no lleva el de 24 h', () => {
    const recent = { ...appt, createdAt: ec('2026-11-11T18:00:00') };
    expect(reminderDecision(recent, '24h', ec('2026-11-11T18:05:00'))).toEqual({ action: 'skip', reason: 'agendada_con_poca_anticipacion' });
    expect(reminderDecision(recent, '2h', ec('2026-11-12T08:00:00'))).toEqual({ action: 'send' });
  });

  it('respeta la restricción del cliente dentro de la ventana y omite si no hay hueco', () => {
    // "No contactar jueves de 07:00 a 12:00": el de 2 h no tiene hueco antes de las 09:00
    const prefs = { no_contact_windows: [{ days: [4], from: '07:00', to: '12:00' }] };
    expect(reminderDecision(appt, '2h', ec('2026-11-12T08:00:00'), prefs)).toEqual({ action: 'skip', reason: 'restriccion_cliente' });
    // "No contactar miércoles de 09:00 a 11:00": el de 24 h espera a las 11:00
    const wed = { no_contact_windows: [{ days: [3], from: '09:00', to: '11:00' }] };
    expect(reminderDecision(appt, '24h', ec('2026-11-11T10:00:00'), wed)).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, '24h', ec('2026-11-11T11:00:00'), wed)).toEqual({ action: 'send' });
  });
});

describe('textos de las plantillas', () => {
  const p = { code: 'COD-123', propertyType: PropertyType.Terreno, city: { name: 'Gualaceo' } };

  it('fecha relativa en hora de Ecuador', () => {
    expect(whenLabel(appt.startsAt, ec('2026-11-12T07:00:00'))).toBe('hoy a las 10:00');
    expect(whenLabel(appt.startsAt, ec('2026-11-11T10:00:00'))).toBe('mañana jueves 12 de noviembre a las 10:00');
    expect(whenLabel(appt.startsAt, ec('2026-11-09T10:00:00'))).toBe('el jueves 12 de noviembre a las 10:00');
    // 23:30 del miércoles en Ecuador ya es jueves en UTC: sigue siendo "mañana"
    expect(whenLabel(appt.startsAt, ec('2026-11-11T23:30:00'))).toBe('mañana jueves 12 de noviembre a las 10:00');
  });

  it('propiedad con artículo correcto y cuerpo del recordatorio', () => {
    // El código es interno: el cliente ve tipo, sector y cantón.
    expect(visitTarget(p)).toBe('al terreno en Gualaceo');
    expect(visitTarget({ ...p, referenceSector: 'Vicente Peña Reyes' })).toBe('al terreno en Vicente Peña Reyes, Gualaceo');
    expect(visitTarget({ ...p, propertyType: PropertyType.Casa })).toBe('a la casa en Gualaceo');
    expect(visitTarget(null)).toBe('con nuestro asesor');
    expect(interestLabel(p)).toBe('el terreno en Gualaceo');
    expect(interestLabel(null)).toBe('encontrar tu propiedad');
    expect(renderReminder('Juan', visitTarget(p), 'mañana jueves 12 de noviembre a las 10:00')).toBe(
      'Hola Juan, te recordamos tu visita al terreno en Gualaceo mañana jueves 12 de noviembre a las 10:00. Si necesitas cambiar el horario, avísanos por aquí.',
    );
    expect(visitTarget(p)).not.toContain('COD-123');
  });

  it('saludo con el primer nombre disponible', () => {
    expect(greetingName(null, 'María José', 'Majo')).toBe('María');
    expect(greetingName(null, '', undefined)).toBe('cliente');
  });
});

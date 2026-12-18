import { PropertyType } from '@prisma/client';
import {
  greetingForHour,
  greetingName,
  interestLabel,
  reminderDecision,
  renderReminder,
  renderReminderText,
  visitTarget,
  whenLabel,
} from './outreach-rules';

// Hora de Ecuador = UTC-5. Visita: jueves 12/11/2026 10:00 (15:00Z), agendada el lunes.
const ec = (iso: string) => new Date(`${iso}-05:00`);
const appt = { startsAt: ec('2026-11-12T10:00:00'), createdAt: ec('2026-11-09T12:00:00') };

describe('reminderDecision (un solo recordatorio, N minutos antes)', () => {
  it('60 min: espera hasta que se abre la ventana y envía una hora antes', () => {
    expect(reminderDecision(appt, 60, ec('2026-11-12T08:50:00'))).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:00:00'))).toEqual({ action: 'send' });
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:50:00'))).toEqual({ action: 'send' });
  });

  it('el adelanto es editable: con 40 min se abre a las 09:20', () => {
    expect(reminderDecision(appt, 40, ec('2026-11-12T09:10:00'))).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, 40, ec('2026-11-12T09:20:00'))).toEqual({ action: 'send' });
  });

  it('pasada la ventana (5 min antes) se omite: no se manda tarde', () => {
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:55:00'))).toEqual({ action: 'skip', reason: 'fuera_de_ventana' });
    expect(reminderDecision(appt, 60, ec('2026-11-12T10:30:00'))).toEqual({ action: 'skip', reason: 'fuera_de_ventana' });
  });

  it('cita agendada ya dentro de la ventana: no se recuerda (el cliente la acaba de pedir)', () => {
    const recent = { ...appt, createdAt: ec('2026-11-12T09:15:00') };
    expect(reminderDecision(recent, 60, ec('2026-11-12T09:20:00'))).toEqual({ action: 'skip', reason: 'agendada_con_poca_anticipacion' });
    const enough = { ...appt, createdAt: ec('2026-11-12T08:30:00') };
    expect(reminderDecision(enough, 60, ec('2026-11-12T09:00:00'))).toEqual({ action: 'send' });
  });

  it('respeta la restricción del cliente: espera mientras dure y omite si la ventana se cierra', () => {
    // "No contactar jueves de 09:00 a 09:30": espera y envía a las 09:30
    const short = { no_contact_windows: [{ days: [4], from: '09:00', to: '09:30' }] };
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:10:00'), short)).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:30:00'), short)).toEqual({ action: 'send' });
    // "No contactar jueves de 09:00 a 12:00": no hay hueco antes de la visita
    const long = { no_contact_windows: [{ days: [4], from: '09:00', to: '12:00' }] };
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:30:00'), long)).toEqual({ action: 'wait' });
    expect(reminderDecision(appt, 60, ec('2026-11-12T09:56:00'), long)).toEqual({ action: 'skip', reason: 'restriccion_cliente' });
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
    expect(renderReminder('Juan', visitTarget(p), 'mañana jueves 12 de noviembre a las 10:00', 'https://maps.app.goo.gl/abc')).toBe(
      'Hola Juan, le recordamos su visita al terreno en Gualaceo mañana jueves 12 de noviembre a las 10:00. Ubicación: https://maps.app.goo.gl/abc. Si necesita cambiar el horario, avísenos por aquí.',
    );
    expect(renderReminder('Juan', 'al terreno en Gualaceo', 'hoy a las 10:00', null)).toContain('Ubicación: se la compartimos por este chat.');
    expect(visitTarget(p)).not.toContain('COD-123');
  });

  it('saludo con el primer nombre disponible', () => {
    expect(greetingName(null, 'María José', 'Majo')).toBe('María');
    expect(greetingName(null, '', undefined)).toBe('cliente');
  });
});

describe('recordatorio por texto libre (línea ASESOR)', () => {
  it('saludo según la hora de Ecuador', () => {
    expect(greetingForHour(ec('2026-11-12T00:10:00'))).toBe('Buenas noches');
    expect(greetingForHour(ec('2026-11-12T09:00:00'))).toBe('Buenos días');
    expect(greetingForHour(ec('2026-11-12T15:00:00'))).toBe('Buenas tardes');
    expect(greetingForHour(ec('2026-11-12T19:00:00'))).toBe('Buenas noches');
  });

  it('en usted, con el link de Maps, sin emojis ni códigos', () => {
    const text = renderReminderText(ec('2026-11-12T09:00:00'), 'Diego', 'al terreno en Gualaceo', 'hoy a las 10:00', 'https://maps.app.goo.gl/abc');
    expect(text).toBe(
      'Buenos días Diego, le recordamos su visita al terreno en Gualaceo hoy a las 10:00. Esta es la ubicación: https://maps.app.goo.gl/abc. Cualquier novedad, me escribe por aquí.',
    );
    expect(text).not.toMatch(/COD-|\p{Extended_Pictographic}/u);
  });

  it('sin nombre y sin link no deja huecos', () => {
    expect(renderReminderText(ec('2026-11-12T15:00:00'), null, 'con nuestro asesor', 'hoy a las 16:00', null)).toBe(
      'Buenas tardes, le recordamos su visita con nuestro asesor hoy a las 16:00. Cualquier novedad, me escribe por aquí.',
    );
  });
});

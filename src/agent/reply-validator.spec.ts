import { splitMessages, validateReply } from './reply-validator';

const HOSTS = ['wa.me', 'google.com', 'maps.app.goo.gl', 'amazonaws.com'];
const ficha = {
  code: 'P-001',
  canton: 'Gualaceo',
  landArea: 450,
  price: 28000,
  services: ['agua', 'luz'],
  locationUrl: 'https://maps.app.goo.gl/abc',
};

describe('validateReply', () => {
  it('acepta cifras que vienen de la ficha', () => {
    const r = validateReply({
      reply: 'Te cuento: son 450 m² en Gualaceo, a USD 28.000. ¿Te gustaría verlo esta semana?',
      intent: 'detalle_propiedad',
      facts: [ficha],
      allowedHosts: HOSTS,
    });
    expect(r.status).toBe('OK');
    expect(r.messages).toHaveLength(1);
  });

  it('bloquea un precio inventado', () => {
    const r = validateReply({
      reply: 'Está en USD 25.000 y se puede negociar.',
      facts: [ficha],
      allowedHosts: HOSTS,
    });
    expect(r.status).toBe('BLOCKED');
    expect(r.violations).toContain('cifra_sin_fuente:25000');
  });

  it('bloquea enlaces de dominios no permitidos', () => {
    const r = validateReply({
      reply: 'Mira aquí: https://otra-inmobiliaria.com/p/1',
      facts: [ficha],
      allowedHosts: HOSTS,
    });
    expect(r.status).toBe('BLOCKED');
  });

  it('bloquea frases de plantilla y suposiciones', () => {
    expect(
      validateReply({ reply: 'Creo que tiene escrituras.', facts: [], allowedHosts: HOSTS }).status,
    ).toBe('BLOCKED');
    expect(
      validateReply({ reply: '¿En qué más puedo ayudarte?', facts: [], allowedHosts: HOSTS }).status,
    ).toBe('BLOCKED');
  });

  it('bloquea intents fuera de alcance declarado', () => {
    expect(
      validateReply({ reply: 'Hola', intent: 'poema', facts: [], allowedHosts: HOSTS }).status,
    ).toBe('BLOCKED');
  });

  it('recorta emojis de más (máximo 1 por mensaje)', () => {
    const r = validateReply({
      reply: '¡Hola, Juan! 😊🏡✨ Qué gusto saludarte.',
      facts: [],
      allowedHosts: HOSTS,
    });
    expect(r.status).toBe('CORRECTED');
    expect(r.messages[0]).toBe('¡Hola, Juan! 😊 Qué gusto saludarte.');
  });

  it('permite números conversacionales pequeños sin fuente', () => {
    expect(
      validateReply({ reply: 'Te propongo 3 horarios.', facts: [], allowedHosts: HOSTS }).status,
    ).toBe('OK');
  });

  it('no repite exactamente el mensaje anterior', () => {
    expect(
      validateReply({
        reply: '¡Hola! ¿Buscas casa o terreno?',
        facts: [],
        allowedHosts: HOSTS,
        previousBotMessage: '¡Hola! ¿Buscas casa o terreno?',
      }).status,
    ).toBe('BLOCKED');
  });
});

describe('splitMessages', () => {
  it('parte en máximo 3 mensajes', () => {
    const parts = splitMessages('Uno.\n\nDos.\n\nTres.\n\nCuatro.');
    expect(parts).toHaveLength(3);
    expect(parts[2]).toContain('Cuatro');
  });
});

describe('validateReply: no dar por agendada una visita que no se registró', () => {
  const run = (reply: string, facts: unknown[] = []) => validateReply({ reply, facts, allowedHosts: HOSTS });
  // Lo que respondió agendar_visita cuando registró la cita (llega como texto JSON desde n8n).
  const booked = { tool: 'agendar_visita', result: JSON.stringify({ ok: true, cita: { cuando: 'lunes, 30 de noviembre, 09:00', propiedad: '01' } }) };

  it.each([
    'Como ya teníamos confirmado que te va bien mañana a las 9:00 a. m., te lo dejo como horario de visita y en breve te escriben.',
    'Queda confirmado que te va bien mañana a las 9:00 a. m.',
    '¡Listo, Martín! Tu visita quedó agendada para el lunes.',
    'Ya te agendé la visita al terreno.',
  ])('bloquea la confirmación sin cita registrada: %s', (reply) => {
    const res = run(reply);
    expect(res.status).toBe('BLOCKED');
    expect(res.violations).toContain('cita_sin_registrar');
  });

  it.each([
    'Solo me falta tu número de WhatsApp para dejar la visita agendada sin errores.',
    'Para dejarla agendada me falta tu número de WhatsApp.',
    '¿Te va bien mantenerla para mañana a las 9:00 a. m.?',
    'Te paso con un asesor para que te coordine la visita.',
  ])('deja pasar lo que no es una confirmación: %s', (reply) => {
    expect(run(reply).violations).not.toContain('cita_sin_registrar');
  });

  it('con la cita registrada por agendar_visita, la confirmación pasa', () => {
    expect(run('¡Listo! Tu visita quedó agendada para el lunes, 30 de noviembre, 09:00.', [booked]).violations).not.toContain(
      'cita_sin_registrar',
    );
  });

  it('con una visita ya agendada antes (contexto del backend), puede mencionarla', () => {
    expect(run('Tu visita sigue agendada para el lunes.', [{ tool: 'visita_agendada', result: { when: 'el lunes' } }]).violations).not.toContain(
      'cita_sin_registrar',
    );
  });
});

describe('validateReply: cifras dichas en turnos anteriores', () => {
  it('repetir "200 m²" que el bot ya dio antes (otro turno) no es una cifra inventada', () => {
    const reply = 'Ese terreno de 200 m² en Gualaceo encaja muy bien para construir. ¿Te cuento más?';
    expect(validateReply({ reply, facts: [], allowedHosts: HOSTS }).violations).toContain('cifra_sin_fuente:200');
    const withHistory = validateReply({
      reply,
      facts: [{ dicho_antes: ['Un terreno en Vicente Peña Reyes con 200 m² de terreno. El precio es de $150.000.'] }],
      allowedHosts: HOSTS,
    });
    expect(withHistory.status).toBe('OK');
  });
});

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

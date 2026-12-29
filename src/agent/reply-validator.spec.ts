import { detectHints, findSecrets, flattenFacts, splitMessages, validateReply } from './reply-validator';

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
      reply:
        'Te cuento: son 450 m² en Gualaceo, a USD 28.000. ¿Te gustaría verlo esta semana?',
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
      validateReply({
        reply: 'Creo que tiene escrituras.',
        facts: [],
        allowedHosts: HOSTS,
      }).status,
    ).toBe('BLOCKED');
    expect(
      validateReply({
        reply: '¿En qué más puedo ayudarte?',
        facts: [],
        allowedHosts: HOSTS,
      }).status,
    ).toBe('BLOCKED');
  });

  it('bloquea intents fuera de alcance declarado', () => {
    expect(
      validateReply({
        reply: 'Hola',
        intent: 'poema',
        facts: [],
        allowedHosts: HOSTS,
      }).status,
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
      validateReply({
        reply: 'Te propongo 3 horarios.',
        facts: [],
        allowedHosts: HOSTS,
      }).status,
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

  it('una lista larga conserva un elemento por línea al dividirse', () => {
    const items = Array.from(
      { length: 8 },
      (_, i) =>
        `- Documento número ${i + 1}: movimientos bancarios de los últimos 6 meses del solicitante`,
    );
    const parts = splitMessages(
      `Estos son los documentos:\n${items.join('\n')}`,
    );
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('\n').split('\n')).toEqual([
      'Estos son los documentos:',
      ...items,
    ]);
    parts.forEach((p) => expect(p.length).toBeLessThanOrEqual(400));
  });
});

describe('validateReply: no dar por agendada una visita que no se registró', () => {
  const run = (reply: string, facts: unknown[] = []) =>
    validateReply({ reply, facts, allowedHosts: HOSTS });
  // Lo que respondió agendar_visita cuando registró la cita (llega como texto JSON desde n8n).
  const booked = {
    tool: 'agendar_visita',
    result: JSON.stringify({
      ok: true,
      cita: { cuando: 'lunes, 30 de noviembre, 09:00', propiedad: '01' },
    }),
  };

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
    expect(
      run(
        '¡Listo! Tu visita quedó agendada para el lunes, 30 de noviembre, 09:00.',
        [booked],
      ).violations,
    ).not.toContain('cita_sin_registrar');
  });

  it('con una visita ya agendada antes (contexto del backend), puede mencionarla', () => {
    expect(
      run('Tu visita sigue agendada para el lunes.', [
        { tool: 'visita_agendada', result: { when: 'el lunes' } },
      ]).violations,
    ).not.toContain('cita_sin_registrar');
  });
});

describe('validateReply: cifras dichas en turnos anteriores', () => {
  it('repetir "200 m²" que el bot ya dio antes (otro turno) no es una cifra inventada', () => {
    const reply =
      'Ese terreno de 200 m² en Gualaceo encaja muy bien para construir. ¿Te cuento más?';
    expect(
      validateReply({ reply, facts: [], allowedHosts: HOSTS }).violations,
    ).toContain('cifra_sin_fuente:200');
    const withHistory = validateReply({
      reply,
      facts: [
        {
          dicho_antes: [
            'Un terreno en Vicente Peña Reyes con 200 m² de terreno. El precio es de $150.000.',
          ],
        },
      ],
      allowedHosts: HOSTS,
    });
    expect(withHistory.status).toBe('OK');
  });
});

describe('validateReply: pedir los datos para agendar no es dar la cita por agendada', () => {
  const faltan = {
    ok: false,
    motivo: 'faltan_datos',
    faltan: 'nombre, telefono_whatsapp',
  };
  const run = (reply: string) =>
    validateReply({ reply, facts: [faltan], allowedHosts: HOSTS });

  it.each([
    // Respuesta real bloqueada el 29/11/2026 (conversación de Instagram)
    '¡Perfecto! Te reservo esa opción apenas me compartas tu nombre y tu número de WhatsApp para dejarte la visita lista 😊\n\n¿Me los envías, por favor?',
    'Para dejarte la visita lista solo necesito tu nombre.',
    'En cuanto me pases tu WhatsApp te dejo la visita agendada.',
    'Apenas me compartas tu nombre, te reservo el lunes a las 10:30.',
    'Una vez que me confirmes tu número, la visita queda agendada.',
    // Ofertas, no citas hechas (respuesta real bloqueada el 29/11/2026, "Dime más sobre este terreno")
    '¡Claro! Este terreno en Vicente Peña Reyes, Gualaceo, tiene 200 m² de terreno y 150 m² de construcción, con 2 locales comerciales.\n\nEl precio es de $150.000. Si quieres, también te puedo contar la ubicación exacta en el mapa o te ayudo a ver si lo agendamos para visita. ¿Te interesa más por el espacio comercial o para otro uso?',
    'Si te parece, lo agendamos para el lunes.',
    'Cuando quieras, reservamos un horario para que lo conozcas.',
    'Podemos dejar la visita lista esta semana si te queda bien.',
    'Te puedo ayudar a que la visita quede agendada.',
  ])('no se bloquea: %s', (reply) => {
    expect(run(reply).violations).not.toContain('cita_sin_registrar');
  });

  it('solo se revisa en respuestas sobre la agenda (una ficha que ofrece agendar no se bloquea)', () => {
    const reply = 'Listo, lo agendamos para el lunes a las 10:30.';
    const withIntent = (intent: string) =>
      validateReply({ reply, intent, facts: [faltan], allowedHosts: HOSTS })
        .violations;
    expect(withIntent('detalle_propiedad')).not.toContain('cita_sin_registrar');
    expect(withIntent('propiedades')).not.toContain('cita_sin_registrar');
    expect(withIntent('agendar')).toContain('cita_sin_registrar');
    expect(withIntent('despedida')).toContain('cita_sin_registrar');
  });

  it('sigue bloqueando la cita dada por hecha sin registrarla', () => {
    expect(
      run('¡Listo! Tu visita quedó agendada para el lunes.').violations,
    ).toContain('cita_sin_registrar');
    expect(
      run('Te reservé el lunes a las 10:30, nos vemos.').violations,
    ).toContain('cita_sin_registrar');
    expect(
      run('Listo, lo agendamos para el lunes a las 10:30.').violations,
    ).toContain('cita_sin_registrar');
    expect(
      run('Perfecto, la visita queda confirmada para el lunes.').violations,
    ).toContain('cita_sin_registrar');
  });
});

describe('validateReply: los códigos son internos y nunca llegan al cliente', () => {
  const tool = {
    codigo: '01',
    tipo: 'Terreno',
    sector: 'Vicente Peña Reyes',
    canton: 'Gualaceo',
    precio_usd: 150000,
  };
  const run = (reply: string, facts: unknown[] = [tool]) =>
    validateReply({ reply, facts, allowedHosts: HOSTS });

  it.each([
    [
      'Te cuento del terreno (código 01) en Gualaceo.',
      'Te cuento del terreno en Gualaceo.',
    ],
    [
      'Es el terreno con el código 01, en Vicente Peña Reyes.',
      'Es el terreno, en Vicente Peña Reyes.',
    ],
    ['Código 01: terreno en Gualaceo.', 'terreno en Gualaceo.'],
    ['El terreno COD-123 tiene agua y luz.', 'El terreno tiene agua y luz.'],
    [
      'Gracias por escribir desde TikTok (ref TK-AB12C). ¿Qué buscas?',
      'Gracias por escribir desde TikTok. ¿Qué buscas?',
    ],
  ])('quita el código: %s', (reply, expected) => {
    const r = run(reply);
    expect(r.violations).toContain('codigo_interno_quitado');
    expect(r.messages.join(' ')).toBe(expected);
    expect(r.status).toBe('CORRECTED');
  });

  it('quita también un código largo, armado con el sector completo', () => {
    const codigo =
      'Gual-SectorElMirador,ComunidaddeLasFlores,ParroquiaSantaMarianita-77';
    for (const [reply, clean] of [
      [`El terreno ${codigo} está en Gualaceo.`, 'El terreno está en Gualaceo.'],
      [
        `El terreno con el código ${codigo} está en Gualaceo.`,
        'El terreno está en Gualaceo.',
      ],
    ]) {
      const r = run(reply, [{ codigo }]);
      expect(r.messages).toEqual([clean]);
      expect(r.violations).toContain('codigo_interno_quitado');
    }
  });

  it('quita un código con letras que vino de las herramientas aunque no vaya rotulado', () => {
    const r = run('Te encantará GUA-12 en Gualaceo.', [{ codigo: 'GUA-12' }]);
    expect(r.messages).toEqual(['Te encantará en Gualaceo.']);
  });

  it('no toca cifras, fechas ni la palabra "referencia"', () => {
    const r = run(
      'Como referencia, el lunes 1 de diciembre a las 09:00 tengo un espacio. Cuesta $150.000.',
    );
    expect(r.status).toBe('OK');
    expect(r.violations).not.toContain('codigo_interno_quitado');
  });

  it('una respuesta que era solo el código se bloquea', () => {
    expect(run('(código 01)').status).toBe('BLOCKED');
  });
});

describe('findSecrets: secretos que jamás salen al cliente (bloqueo duro)', () => {
  it.each([
    ['jwt', 'Tu token es eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'],
    ['clave_openai', 'La clave es sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'],
    ['clave_aws', 'AKIAWKJWPRAKXP7JP5TA'],
    ['token_meta', 'EAAGm0PX4ZCpsBAKZCZBabcdefghijklmnopqrstuvwxyz0123'],
    ['cadena_conexion', 'postgresql://postgres:secreto@72.60.125.72:5432/db'],
    ['variable_entorno', 'N8N_HMAC_SECRET=abc123'],
    ['contrasena', 'tu contraseña: Hola1234'],
    ['id_interno', 'Tu lead es c930ef76-aaed-45a6-8425-03bb74295139'],
    ['token_bearer', 'Authorization: Bearer abcdefghijklmnop1234'],
  ])('%s', (kind, text) => {
    expect(findSecrets(text)).toContain(kind);
    expect(validateReply({ reply: text, facts: [], allowedHosts: HOSTS }).violations).toContain(`dato_sensible:${kind}`);
  });

  it('no confunde texto normal, precios, horas ni enlaces permitidos con secretos', () => {
    expect(findSecrets('Tiene 200 m² y cuesta $150.000. ¿Te queda el lunes a las 10:30 a. m.?')).toEqual([]);
    expect(
      findSecrets(
        'Fotos: https://bryan-realstate-storage.s3.us-east-1.amazonaws.com/uploads/77e4f979-3674-4688-9ed2-e6355034886c.jpg?X-Amz-Signature=2449b647db1f3b96276db112a14f4dd9b454a4acc2e0a1263cfd7d9e4b39cab7',
      ),
    ).toEqual([]);
    expect(findSecrets('Escríbenos al WhatsApp: https://wa.me/593999999999')).toEqual([]);
  });
});

describe('detectHints: correos que no salen de las fuentes', () => {
  it('marca el correo de otra persona, no el del propio cliente', () => {
    const facts = flattenFacts([{ correo: 'claudio@mail.com' }]);
    expect(detectHints({ reply: 'Te escribo a claudio@mail.com', factsText: facts })).not.toContain('correo_sin_fuente:claudio@mail.com');
    expect(detectHints({ reply: 'Escríbele a maria.lopez@mail.com', factsText: facts })).toContain('correo_sin_fuente:maria.lopez@mail.com');
  });
});

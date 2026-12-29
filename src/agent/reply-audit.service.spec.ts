jest.mock('../ai/reply-auditor-ai.service', () => ({
  ReplyAuditorAiService: class {},
}));

import { MessageDirection, MessageSender } from '@prisma/client';
import {
  ReplyAuditService,
  safeHandoffReply,
  trimForAudit,
} from './reply-audit.service';

const claims = {
  sub: 'conversation' as const,
  lid: 'lead-1',
  cid: 'conv-1',
  iat: 0,
  exp: 0,
};

const ficha = {
  tool: 'detalle_propiedad',
  result: JSON.stringify([
    {
      encontrada: true,
      codigo: '01',
      tipo: 'Terreno',
      area_terreno_m2: 200,
      area_construccion_m2: 150,
      precio_usd: 150000,
      fotos: ['https://bucket.s3.amazonaws.com/a.jpg?X-Amz-Signature=abc'],
    },
  ]),
};

const make = (
  auditorResult: unknown,
  opts: {
    messages?: {
      content: string;
      direction: MessageDirection;
      senderType: MessageSender;
    }[];
    handoff?: string | null;
  } = {},
) => {
  const prisma = {
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({
        maxEmojisPerMessage: 1,
        companyWaNumber: null,
        guideMessages: null,
        aiModel: 'gpt-5.4-mini',
      })),
    },
    lead: {
      findUnique: jest.fn(async () => ({
        firstName: null,
        lastName: null,
        email: null,
        refCode: 'IG-1',
        phone: null,
        property: null,
        client: null,
      })),
    },
    message: { findMany: jest.fn(async () => opts.messages ?? []) },
    appointment: { findFirst: jest.fn(async () => null) },
  };
  const auditor = {
    audit: jest.fn(async () => auditorResult),
    handoffMessage: jest.fn(async () => opts.handoff ?? null),
  };
  const service = new ReplyAuditService(prisma as never, auditor as never);
  return { service, auditor };
};

const verdict = (
  v: 'PASS' | 'FIX' | 'BLOCK',
  fixed = '',
  issues: { rule: string; quote: string; reason: string }[] = [],
  handoffReply = '',
  advisorNote = '',
) => ({
  verdict: v,
  fixedReply: fixed,
  issues,
  handoffReply,
  advisorNote,
  model: 'gpt-5.4-mini',
  latencyMs: 900,
});

// Respuesta real que las reglas por palabras bloquearon el 29/11/2026 (cita_sin_registrar).
const REAL_REPLY =
  '¡Claro! Este terreno tiene 200 m² de terreno y 150 m² de construcción.\n\nEl precio es de $150.000. Si quieres, te ayudo a ver si lo agendamos para visita. ¿Te interesa?';

// La hora que dijo el cliente: las reglas fijas la marcan (cifra mayor a 10 sin fuente en herramientas).
const CLIENT_TIME_REPLY =
  'Perfecto, el lunes a las 11 entonces. ¿Me compartes tu nombre?';

describe('ReplyAuditService', () => {
  it('PASS: se envía tal cual, aunque las reglas por palabras lo marquen (van solo como pistas)', async () => {
    const { service, auditor } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: CLIENT_TIME_REPLY,
      intent: 'agendar',
      facts: [ficha],
    });
    expect(r.status).toBe('OK');
    expect(r.messages.join('\n\n')).toBe(CLIENT_TIME_REPLY);
    const sent = (
      auditor.audit.mock.calls[0] as unknown as [
        { pistas: string[]; fuentes: { herramientas: unknown[] } },
      ]
    )[0];
    expect(sent.pistas).toContain('cifra_sin_fuente:11'); // la pista llega, pero decide la IA
    expect(JSON.stringify(sent.fuentes.herramientas)).not.toContain(
      'X-Amz-Signature',
    ); // fotos fuera
  });

  it('la respuesta real bloqueada el 29/11 llega íntegra al auditor', async () => {
    const { service, auditor } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: REAL_REPLY,
      intent: 'detalle_propiedad',
      facts: [ficha],
    });
    expect(r.status).toBe('OK');
    expect(
      (auditor.audit.mock.calls[0] as unknown as [{ respuesta: string }])[0]
        .respuesta,
    ).toBe(REAL_REPLY);
  });

  it('FIX: se envía la corrección y quedan los problemas', async () => {
    const fixed =
      'Este terreno tiene 200 m² de terreno. ¿Te gustaría conocerlo?';
    const { service } = make(
      verdict('FIX', fixed, [
        {
          rule: 'R2',
          quote: 'quedó agendada',
          reason: 'sin agendar_visita ok',
        },
      ]),
    );
    const r = await service.audit(claims, {
      reply: 'Este terreno tiene 200 m² de terreno. Tu visita quedó agendada.',
      intent: 'agendar',
      facts: [ficha],
    });
    expect(r.status).toBe('CORRECTED');
    expect(r.messages).toEqual([fixed]);
    expect(r.violations).toEqual(
      expect.arrayContaining(['auditor_corrigio', 'auditor:R2']),
    );
    expect(r.finalReply).toBe(fixed);
  });

  it('FIX que agrega una cifra que no estaba: se rechaza y se bloquea', async () => {
    const { service } = make(verdict('FIX', 'El precio es de $120.000.'));
    const r = await service.audit(claims, {
      reply: 'El precio es de $150.000.',
      intent: 'detalle_propiedad',
      facts: [ficha],
    });
    expect(r.status).toBe('BLOCKED');
    expect(r.violations).toContain('auditor_correccion_rechazada');
  });

  it('FIX que agrega un enlace: se rechaza', async () => {
    const { service } = make(
      verdict('FIX', 'Mira: https://wa.me/593999999999'),
    );
    const r = await service.audit(claims, {
      reply: 'Escríbenos por aquí.',
      intent: 'empresa',
      facts: [],
    });
    expect(r.status).toBe('BLOCKED');
  });

  it('BLOCK: no se envía nada (el controlador manda el mensaje de respaldo)', async () => {
    const { service } = make(
      verdict('BLOCK', '', [
        { rule: 'R3', quote: 'te hago 10% de descuento', reason: 'negocia' },
      ]),
    );
    const r = await service.audit(claims, {
      reply: 'Te hago 10% de descuento.',
      intent: 'propiedades',
      facts: [],
    });
    expect(r).toMatchObject({
      status: 'BLOCKED',
      messages: [],
      finalReply: null,
    });
    expect(r.violations).toEqual(
      expect.arrayContaining(['auditor:R3', 'auditor_bloqueo']),
    );
  });

  it('auditor no disponible: reglas fijas de siempre (y queda la marca)', async () => {
    const { service } = make(null);
    const r = await service.audit(claims, {
      reply: CLIENT_TIME_REPLY,
      intent: 'agendar',
      facts: [ficha],
    });
    expect(r.usedFallbackRules).toBe(true);
    expect(r.violations).toEqual(
      expect.arrayContaining(['auditor_no_disponible', 'cifra_sin_fuente:11']),
    );
    expect(r.status).toBe('BLOCKED');
  });

  it('enlace de un dominio no permitido: bloqueo duro sin llamar a la IA', async () => {
    const { service, auditor } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: 'Mira https://otra-inmobiliaria.com/x',
      intent: 'propiedades',
      facts: [],
    });
    expect(r.status).toBe('BLOCKED');
    expect(auditor.audit).not.toHaveBeenCalled();
  });

  it('códigos internos: se quitan antes de auditar', async () => {
    const { service, auditor } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: 'Te cuento del terreno (código 01) en Gualaceo.',
      intent: 'detalle_propiedad',
      facts: [ficha],
    });
    expect(
      (auditor.audit.mock.calls[0] as unknown as [{ respuesta: string }])[0]
        .respuesta,
    ).toBe('Te cuento del terreno en Gualaceo.');
    expect(r).toMatchObject({
      status: 'CORRECTED',
      messages: ['Te cuento del terreno en Gualaceo.'],
    });
  });

  it('lo que ya dijo el bot y lo que escribió el cliente llegan como fuentes (sin el mensaje de respaldo)', async () => {
    const { service, auditor } = make(verdict('PASS'), {
      messages: [
        {
          content:
            'Déjame confirmarlo con un asesor para no darte un dato incorrecto 🙌 En un momento te escribe.',
          direction: MessageDirection.OUT,
          senderType: MessageSender.BOT,
        },
        {
          content: 'El lunes a las 11',
          direction: MessageDirection.IN,
          senderType: MessageSender.CONTACT,
        },
        {
          content: 'Tiene 200 m² de terreno.',
          direction: MessageDirection.OUT,
          senderType: MessageSender.BOT,
        },
      ],
    });
    await service.audit(claims, {
      reply: 'Perfecto, el lunes a las 11.',
      intent: 'agendar',
      facts: [],
    });
    const sent = (
      auditor.audit.mock.calls[0] as unknown as [
        { fuentes: { dicho_antes: string[] }; mensajes_del_cliente: string[] },
      ]
    )[0];
    expect(sent.fuentes.dicho_antes).toEqual(['Tiene 200 m² de terreno.']);
    expect(sent.mensajes_del_cliente).toEqual(['El lunes a las 11']);
  });

  it('emojis de más: se recortan también con PASS', async () => {
    const { service } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: '¡Hola! 😊🏡',
      intent: 'saludo',
      facts: [],
    });
    expect(r).toMatchObject({ status: 'CORRECTED', messages: ['¡Hola! 😊'] });
  });
});

describe('trimForAudit', () => {
  it('interpreta los resultados de n8n (texto JSON) y quita las fotos', () => {
    const out = trimForAudit(ficha) as {
      result: { fotos?: unknown; precio_usd: number }[];
    };
    expect(out.result[0].precio_usd).toBe(150000);
    expect(out.result[0].fotos).toBeUndefined();
  });
});

describe('ReplyAuditService: toda respuesta bloqueada pasa a un asesor', () => {
  it('no corta las preguntas frecuentes: el auditor debe ver la misma lista que el agente', () => {
    const faq = Array.from({ length: 45 }, (_, i) => ({ question: `p${i}` }));
    expect(trimForAudit(faq)).toHaveLength(45);
  });

  it('las fotos que envió el asistente no cuentan como algo que dijo', async () => {
    const { service, auditor } = make(
      { verdict: 'PASS', issues: [], fixedReply: '', model: 'm', latencyMs: 1 },
      {
        messages: [
          {
            content: '[image]',
            direction: MessageDirection.OUT,
            senderType: MessageSender.BOT,
          },
          {
            content: 'Aquí le envío las fotos.',
            direction: MessageDirection.OUT,
            senderType: MessageSender.BOT,
          },
        ],
      },
    );
    await service.audit(claims, { reply: 'Con gusto.' });
    expect(auditor.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        fuentes: expect.objectContaining({
          dicho_antes: ['Aquí le envío las fotos.'],
        }),
      }),
      expect.anything(),
    );
  });

  it('BLOCK del auditor: usa el aviso que redactó la IA y su nota para el asesor', async () => {
    const { service, auditor } = make(
      verdict(
        'BLOCK',
        '',
        [{ rule: 'R3', quote: 'te lo dejo en menos', reason: 'negocia' }],
        'Gracias por tu paciencia, Ana. Un asesor te escribe en breve para ayudarte 🙌',
        'Quería ofrecer una rebaja; eso lo decide un asesor.',
      ),
    );
    const r = await service.audit(claims, {
      reply: 'Te lo dejo en menos.',
      intent: 'propiedades',
      facts: [],
    });
    expect(r).toMatchObject({
      status: 'BLOCKED',
      handoffReply:
        'Gracias por tu paciencia, Ana. Un asesor te escribe en breve para ayudarte 🙌',
      escalationReason: 'Quería ofrecer una rebaja; eso lo decide un asesor.',
      sensitive: false,
    });
    expect(auditor.handoffMessage).not.toHaveBeenCalled();
  });

  it('si el aviso del auditor trae datos (cifras, enlaces), se pide otro a la IA', async () => {
    const { service, auditor } = make(
      verdict('BLOCK', '', [], 'Un asesor te llama a las 15:00 💬'),
      {
        handoff: 'Un asesor se comunica contigo en breve 😊',
      },
    );
    const r = await service.audit(claims, {
      reply: 'x',
      intent: 'propiedades',
      facts: [],
    });
    expect(auditor.handoffMessage).toHaveBeenCalled();
    expect(r.handoffReply).toBe('Un asesor se comunica contigo en breve 😊');
    expect(r.escalationReason).toMatch(/no se envió/);
  });

  it('secreto en la respuesta: bloqueo duro sin auditar, aviso por IA, motivo sin copiar el dato', async () => {
    const { service, auditor } = make(verdict('PASS'), {
      handoff: 'Enseguida te escribe un asesor.',
    });
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const r = await service.audit(claims, {
      reply: `Tu acceso: ${jwt}`,
      intent: 'empresa',
      facts: [],
    });
    expect(auditor.audit).not.toHaveBeenCalled();
    expect(r).toMatchObject({
      status: 'BLOCKED',
      sensitive: true,
      handoffReply: 'Enseguida te escribe un asesor.',
    });
    expect(r.escalationReason).toMatch(/dato sensible \(jwt\)/);
    expect(r.escalationReason).not.toContain('eyJ');
  });

  it('R8 del auditor (dato de otro cliente): sensible, el motivo describe el tipo de dato', async () => {
    const { service } = make(
      verdict('BLOCK', '', [
        { rule: 'R8', quote: 'teléfono de otro cliente', reason: 'dato ajeno' },
      ]),
      {
        handoff: 'Un asesor te contacta en breve.',
      },
    );
    const r = await service.audit(claims, {
      reply: 'El otro interesado es Juan, 0991234567.',
      intent: 'propiedades',
      facts: [],
    });
    expect(r.sensitive).toBe(true);
    expect(r.escalationReason).toContain(
      'dato sensible: teléfono de otro cliente',
    );
  });

  it('sin IA disponible: sin aviso redactado (el controlador usa el mensaje guía) y sigue escalando', async () => {
    const { service } = make(null);
    const r = await service.audit(claims, {
      reply: 'Perfecto, el lunes a las 11 entonces.',
      intent: 'agendar',
      facts: [],
    });
    expect(r).toMatchObject({
      status: 'BLOCKED',
      handoffReply: null,
      usedFallbackRules: true,
    });
    expect(r.escalationReason).toMatch(/cifra sin fuente \(11\)/);
  });

  it('respuesta que pasa: nada de escalamiento', async () => {
    const { service, auditor } = make(verdict('PASS'));
    const r = await service.audit(claims, {
      reply: 'Hola, ¿qué buscas?',
      intent: 'saludo',
      facts: [],
    });
    expect(r).toMatchObject({
      status: 'OK',
      handoffReply: null,
      escalationReason: null,
    });
    expect(auditor.handoffMessage).not.toHaveBeenCalled();
  });
});

describe('safeHandoffReply', () => {
  const hosts = ['wa.me'];
  it('acepta un aviso limpio y rechaza cifras, enlaces, secretos o textos largos', () => {
    expect(
      safeHandoffReply(
        '¡Gracias, Ana! Un asesor te escribe en breve 🙌',
        hosts,
      ),
    ).toBeTruthy();
    expect(safeHandoffReply('Un asesor te llama a las 3', hosts)).toBeNull();
    expect(
      safeHandoffReply('Escríbenos a https://wa.me/593', hosts),
    ).toBeNull();
    expect(safeHandoffReply('Visita www.ejemplo.com', hosts)).toBeNull();
    expect(safeHandoffReply('x'.repeat(400), hosts)).toBeNull();
    expect(safeHandoffReply('', hosts)).toBeNull();
  });
});

import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { AgentToolsController } from './agent-tools.controller';
import { validateSync } from 'class-validator';
import { HandoffDto, ValidateReplyDto } from './dto/agent-tools.dto';
import {
  DEFAULT_VISIT_HOURS,
  describeWeeklyHours,
} from '../lead-capture/utils/schedule';

jest.mock('uuid', () => ({ v4: () => 'id' }));

const req = { conversation: { lid: 'lead-1', cid: 'conv-1' } } as never;

const makeController = (hasImages = false) => {
  const store = new Map<string, string>();
  const redis = {
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => store.set(k, v)),
    del: jest.fn(async (k: string) => store.delete(k)),
    incr: jest.fn(async () => 1),
    expire: jest.fn(async () => 1),
  };
  const tools = {
    // Con imagen, el servicio no deja al cliente sin respuesta (salvo que quiera vender).
    handoff: jest.fn(
      async (
        _claims: unknown,
        _reason: string,
        _blocked: unknown,
        silent: boolean,
        hold: string | null,
        _summary?: string,
      ) => ({
        ok: true,
        sinRespuesta:
          hold === 'oferta_concreta' || (silent && (!!hold || !hasImages)),
      }),
    ),
    turnHasImages: jest.fn(async () => hasImages),
  };
  const audit = {
    audit: jest.fn(async () => ({
      status: 'OK',
      messages: ['hola'],
      violations: [],
      originalReply: 'hola',
      finalReply: 'hola',
    })),
  };
  const prisma = {
    leadCaptureSettings: { findFirst: jest.fn(async () => null) },
    aiReplyAudit: { create: jest.fn(async () => ({})) },
  };
  const controller = new AgentToolsController(
    tools as never,
    {} as never,
    prisma as never,
    {} as never,
    redis as never,
    audit as never,
    { pendingPhotos: async () => 0, discard: async () => undefined } as never,
    {} as never,
  );
  return { controller, tools, audit };
};

describe('traspaso sin respuesta al cliente', () => {
  it('no envía ningún mensaje en ese turno y no usa el aviso de respaldo', async () => {
    const { controller, tools, audit } = makeController();
    await controller.handoff(req, {
      motivo: 'oferta concreta: 70.000',
      sinRespuesta: true,
    } as never);
    expect(tools.handoff).toHaveBeenCalledWith(
      expect.anything(),
      'oferta concreta: 70.000',
      undefined,
      true,
      null,
      undefined,
    );
    const res = await controller.validate(req, { reply: 'texto' } as never);
    expect(res).toMatchObject({ messages: [], escalate: false });
    expect(audit.audit).not.toHaveBeenCalled();
    // Solo vale para ese turno.
    const next = await controller.validate(req, { reply: 'hola' } as never);
    expect(next.messages).toEqual(['hola']);
  });

  it('quiere vender: no envía nada y avisa que quede en espera', async () => {
    const { controller, tools } = makeController();
    await controller.handoff(req, {
      motivo: 'vende un terreno en Bullcay',
      sinRespuesta: true,
      quiereVender: true,
    } as never);
    expect(tools.handoff).toHaveBeenCalledWith(
      expect.anything(),
      'vende un terreno en Bullcay',
      undefined,
      true,
      'quiere_vender',
      undefined,
    );
    const res = await controller.validate(req, { reply: 'texto' } as never);
    expect(res).toMatchObject({ messages: [], escalate: false });
  });

  it('oferta concreta: no envía nada aunque el agente olvide pedirlo', async () => {
    const { controller, tools } = makeController();
    const dto = plainToInstance(HandoffDto, {
      conversationToken: 'x'.repeat(30),
      motivo: 'oferta de $70.000 por la casa en Certag',
      ofertaConcreta: 'true',
    });
    expect(
      validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toEqual([]);
    await controller.handoff(req, dto);
    expect(tools.handoff.mock.calls[0][4]).toBe('oferta_concreta');
    const res = await controller.validate(req, { reply: 'texto' } as never);
    expect(res).toMatchObject({ messages: [], escalate: false });
  });

  it('un traspaso normal sí envía la respuesta', async () => {
    const { controller } = makeController();
    await controller.handoff(req, { motivo: 'queja' } as never);
    const res = await controller.validate(req, { reply: 'hola' } as never);
    expect(res.messages).toEqual(['hola']);
  });

  it('acepta la respuesta vacía que manda el agente al dejar la consulta pendiente', () => {
    const dto = plainToInstance(ValidateReplyDto, {
      conversationToken: 'x'.repeat(30),
      reply: '',
    });
    expect(validateSync(dto)).toEqual([]);
  });

  it('acepta el resumen del agente y lo pasa a la nota', async () => {
    const dto = plainToInstance(HandoffDto, {
      conversationToken: 'x'.repeat(30),
      motivo: 'queja',
      resumen: 'Reclama por una visita.',
    });
    expect(validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    const { controller, tools } = makeController();
    await controller.handoff(req, dto);
    expect(tools.handoff.mock.calls[0][5]).toBe('Reclama por una visita.');
  });

  it('un resumen demasiado largo se recorta: no debe impedir el traspaso', () => {
    const dto = plainToInstance(HandoffDto, {
      conversationToken: 'x'.repeat(30),
      motivo: 'm'.repeat(900),
      resumen: 'r'.repeat(5000),
    });
    expect(validateSync(dto)).toEqual([]);
    expect(dto.resumen).toHaveLength(600);
  });

  it('imagen y respuesta vacía: el cliente recibe un mensaje breve', async () => {
    const { controller, audit } = makeController(true);
    await controller.handoff(req, { motivo: 'x', sinRespuesta: true } as never);
    const res = await controller.validate(req, { reply: ' ' } as never);
    expect(res.messages).toEqual([
      'Con gusto, permítame revisarlo y en breve le escribimos.',
    ]);
    expect(res.escalate).toBe(false);
    expect(audit.audit).not.toHaveBeenCalled();
  });

  it('respuesta vacía sin motivo: pasa a una persona', async () => {
    const { controller, audit } = makeController();
    const res = await controller.validate(req, { reply: '' } as never);
    expect(res).toMatchObject({ messages: [], escalate: true });
    expect(audit.audit).not.toHaveBeenCalled();
  });

  it.each([
    [true, true],
    ['true', true],
    [false, false],
    ['false', false],
  ])('sinRespuesta %p → %p', (value, expected) => {
    const dto = plainToInstance(
      HandoffDto,
      { motivo: 'x', sinRespuesta: value },
    );
    expect(dto.sinRespuesta).toBe(expected);
  });
});

it('describe el horario de visitas agrupando días iguales', () => {
  expect(describeWeeklyHours(DEFAULT_VISIT_HOURS)).toBe(
    'lunes a viernes de 09:00 a 17:00; sábado de 09:00 a 13:00',
  );
});

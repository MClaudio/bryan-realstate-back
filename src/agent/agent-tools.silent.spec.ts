import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { AgentToolsController } from './agent-tools.controller';
import { HandoffDto } from './dto/agent-tools.dto';
import {
  DEFAULT_VISIT_HOURS,
  describeWeeklyHours,
} from '../lead-capture/utils/schedule';

jest.mock('uuid', () => ({ v4: () => 'id' }));

const req = { conversation: { lid: 'lead-1', cid: 'conv-1' } } as never;

const makeController = () => {
  const store = new Map<string, string>();
  const redis = {
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => store.set(k, v)),
    del: jest.fn(async (k: string) => store.delete(k)),
    incr: jest.fn(async () => 1),
    expire: jest.fn(async () => 1),
  };
  const tools = { handoff: jest.fn(async () => ({ ok: true })) };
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
    );
    const res = await controller.validate(req, { reply: 'texto' } as never);
    expect(res).toMatchObject({ messages: [], escalate: false });
    expect(audit.audit).not.toHaveBeenCalled();
    // Solo vale para ese turno.
    const next = await controller.validate(req, { reply: 'hola' } as never);
    expect(next.messages).toEqual(['hola']);
  });

  it('un traspaso normal sí envía la respuesta', async () => {
    const { controller } = makeController();
    await controller.handoff(req, { motivo: 'queja' } as never);
    const res = await controller.validate(req, { reply: 'hola' } as never);
    expect(res.messages).toEqual(['hola']);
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

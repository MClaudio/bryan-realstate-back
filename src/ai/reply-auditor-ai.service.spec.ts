import {
  ReplyAuditorAiService,
  ReplyAuditInput,
} from './reply-auditor-ai.service';
import type { AiConfig } from './ai.config';

const config = (over: Partial<AiConfig['replyAuditor']> = {}): AiConfig => ({
  apiKey: 'test-key',
  model: 'gpt-4.1-mini',
  temperature: 0,
  maxOutputTokens: 600,
  timeoutMs: 1000,
  maxRetries: 0,
  contactParser: { enabled: true, concurrency: 2, defaultCountry: 'EC' },
  propertyDescription: {
    enabled: true,
    temperature: 0.4,
    maxOutputTokens: 1500,
    autoGenerateOnSave: true,
  },
  criteria: {
    enabled: true,
    model: 'm',
    temperature: 0,
    maxOutputTokens: 4000,
    batchSize: 20,
    timeoutMs: 1000,
  },
  replyAuditor: { enabled: true, model: null, timeoutMs: 8000, ...over },
  handoffNote: { enabled: true, model: 'm', visionModel: 'm', timeoutMs: 1000 },
});

const input: ReplyAuditInput = {
  respuesta: 'Hola',
  intencion: 'saludo',
  fuentes: {
    herramientas: [],
    cliente: null,
    propiedad_de_interes: null,
    dicho_antes: [],
  },
  mensajes_del_cliente: ['Hola'],
  pistas: [],
};

const withCompletion = (
  service: ReplyAuditorAiService,
  impl: () => Promise<unknown>,
) => {
  const create = jest.fn(impl);
  service.setClient({ chat: { completions: { create } } } as never);
  return create;
};

describe('ReplyAuditorAiService', () => {
  it('veredicto válido: lo devuelve con modelo y latencia; modelo del agente con reasoning_effort y sin temperature', async () => {
    const service = new ReplyAuditorAiService(config());
    const create = withCompletion(service, async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              verdict: 'FIX',
              fixed_reply: 'Hola!',
              issues: [{ rule: 'R6', quote: 'x', reason: 'y' }],
            }),
          },
        },
      ],
    }));
    const r = await service.audit(input, 'gpt-5.4-mini');
    expect(r).toMatchObject({
      verdict: 'FIX',
      fixedReply: 'Hola!',
      model: 'gpt-5.4-mini',
      issues: [{ rule: 'R6' }],
    });
    const [params, options] = create.mock.calls[0] as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    expect(params.reasoning_effort).toBe('low');
    expect(params.temperature).toBeUndefined();
    expect(options).toEqual({ timeout: 8000, maxRetries: 0 });
  });

  it('modelo sin razonamiento: temperature 0; OPENAI_AUDITOR_MODEL manda sobre el del agente', async () => {
    const service = new ReplyAuditorAiService(
      config({ model: 'gpt-4.1-mini' }),
    );
    const create = withCompletion(service, async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              verdict: 'PASS',
              fixed_reply: '',
              issues: [],
            }),
          },
        },
      ],
    }));
    await service.audit(input, 'gpt-5.4-mini');
    const [params] = create.mock.calls[0] as unknown as [
      Record<string, unknown>,
    ];
    expect(params).toMatchObject({ model: 'gpt-4.1-mini', temperature: 0 });
  });

  it('error, timeout o veredicto inválido: null (el llamador usa las reglas fijas)', async () => {
    const service = new ReplyAuditorAiService(config());
    withCompletion(service, async () => {
      throw new Error('Request timed out.');
    });
    expect(await service.audit(input)).toBeNull();
    withCompletion(service, async () => ({
      choices: [{ message: { content: '{"verdict":"MAYBE"}' } }],
    }));
    expect(await service.audit(input)).toBeNull();
  });

  it('desactivado: null sin llamar a OpenAI', async () => {
    const service = new ReplyAuditorAiService(config({ enabled: false }));
    const create = withCompletion(service, async () => ({}));
    expect(await service.audit(input)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('ReplyAuditorAiService.handoffMessage', () => {
  it('redacta el aviso de traspaso sin recibir la respuesta bloqueada', async () => {
    const service = new ReplyAuditorAiService(config());
    const create = withCompletion(service, async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              message: 'Un asesor te escribe en breve, Ana 😊',
            }),
          },
        },
      ],
    }));
    const msg = await service.handoffMessage(
      { nombre: 'Ana', mensajes_del_cliente: ['Hola'], dicho_antes: [] },
      'gpt-5.4-mini',
    );
    expect(msg).toBe('Un asesor te escribe en breve, Ana 😊');
    const [params] = create.mock.calls[0] as unknown as [
      { messages: { content: string }[] },
    ];
    expect(params.messages[1].content).not.toContain('respuesta');
  });

  it('error: null (el controlador usa el mensaje guía)', async () => {
    const service = new ReplyAuditorAiService(config());
    withCompletion(service, async () => {
      throw new Error('down');
    });
    expect(
      await service.handoffMessage({
        nombre: null,
        mensajes_del_cliente: [],
        dicho_antes: [],
      }),
    ).toBeNull();
  });
});

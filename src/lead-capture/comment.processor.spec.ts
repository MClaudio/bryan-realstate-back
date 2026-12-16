import {
  CommentStatus,
  LeadChannel,
  Prisma,
  PropertyType,
} from '@prisma/client';
import { CommentProcessor } from './comment.processor';

const now = Math.floor(Date.now() / 1000);

const property = {
  id: 'prop-1',
  code: 'P-001',
  propertyType: PropertyType.Terreno,
  referenceSector: null,
  landArea: 450,
  constructionArea: 0,
  price: 28000,
  hasBasicServices: true,
  basicServices: ['agua', 'luz'],
  advisorId: 'advisor-1',
  city: { name: 'Gualaceo' },
};

const makeWorld = (
  opts: {
    match?: Record<string, unknown>;
    post?: Record<string, unknown> | null;
    n8n?: unknown;
    duplicate?: boolean;
    metaConfig?: Record<string, unknown> | null;
  } = {},
) => {
  const updates: Record<string, unknown>[] = [];
  const prisma = {
    integrationCredential: {
      findUnique: jest.fn(async () =>
        opts.metaConfig === undefined
          ? { config: { pageId: 'page-1', igUserId: 'ig-1' } }
          : opts.metaConfig && { config: opts.metaConfig },
      ),
    },
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({
        commentWindowDays: 7,
        companyWaNumber: '+593999999999',
        publicReplyVariants: [],
        defaultDmTemplate: null,
      })),
    },
    socialComment: {
      create: jest.fn(async () => {
        if (opts.duplicate)
          throw new Prisma.PrismaClientKnownRequestError('dup', {
            code: 'P2002',
            clientVersion: 'x',
          });
        return { id: 'sc-1' };
      }),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        updates.push(data);
        return {};
      }),
    },
    property: {
      findUnique: jest.fn(async () => property),
      findMany: jest.fn(async () => [property]),
    },
    socialPost: {
      findUnique: jest.fn(async () =>
        opts.post === undefined
          ? {
              id: 'post-1',
              autoReplyEnabled: true,
              dmTemplate: null,
              publicReplyVariants: ['¡Te escribimos por interno!'],
            }
          : opts.post,
      ),
    },
    lead: { update: jest.fn(async () => ({})) },
  };
  const core = {
    upsertIdentity: jest.fn(async () => ({ id: 'id-1', clientId: null })),
    ensureLead: jest.fn(async () => ({
      lead: {
        id: 'lead-1',
        refCode: 'FB-AB12C',
        propertyId: 'prop-1',
        socialPostId: 'post-1',
        assignedUserId: 'advisor-1',
      },
      created: true,
    })),
    addEvent: jest.fn(async () => ({})),
    notifyOwnerOrAdmins: jest.fn(async () => undefined),
  };
  const matcher = {
    matchComment: jest.fn(
      async () =>
        opts.match ?? {
          propertyId: 'prop-1',
          socialPostId: 'post-1',
          keyword: 'gualaceo',
          via: 'post_keyword',
          ambiguousPropertyIds: [],
        },
    ),
  };
  const n8n = {
    call: jest.fn(
      async () =>
        opts.n8n ?? {
          ok: true,
          status: 200,
          data: {
            dm: { ok: true, id: 'm1' },
            publicReply: { ok: true, id: 'c2' },
          },
        },
    ),
  };
  const processor = new CommentProcessor(
    prisma as never,
    { register: jest.fn() } as never,
    core as never,
    matcher as never,
    n8n as never,
  );
  return { processor, prisma, core, matcher, n8n, updates };
};

const event = (data: Record<string, unknown>) =>
  ({
    payload: {
      platform: 'FACEBOOK',
      commentId: 'c1',
      postId: 'post-A',
      text: 'Gualaceo!',
      authorId: 'u1',
      authorName: 'Juan Pérez',
      createdTime: now,
      verb: 'add',
      ...data,
    },
  }) as never;

describe('CommentProcessor: solo la cuenta conectada (la app de Meta la comparte Chatwoot)', () => {
  it('comentario en la página conectada: se procesa', async () => {
    const w = makeWorld();
    await w.processor.handle(event({ accountId: 'page-1' }));
    expect(w.n8n.call).toHaveBeenCalled();
  });

  it('comentario en la página o el Instagram de otra empresa: se ignora sin guardarlo', async () => {
    const w = makeWorld();
    await expect(
      w.processor.handle(event({ accountId: 'page-otra' })),
    ).resolves.toBe('IGNORED');
    await expect(
      w.processor.handle(
        event({ platform: 'INSTAGRAM', accountId: 'ig-otra' }),
      ),
    ).resolves.toBe('IGNORED');
    expect(w.prisma.socialComment.create).not.toHaveBeenCalled();
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('Instagram de otra cuenta cuando la página conectada no tiene Instagram: se ignora', async () => {
    const w = makeWorld({ metaConfig: { pageId: 'page-1' } });
    await expect(
      w.processor.handle(
        event({ platform: 'INSTAGRAM', accountId: 'ig-otra' }),
      ),
    ).resolves.toBe('IGNORED');
  });

  it('sin accountId (eventos anteriores), con el id "0" de las pruebas de Meta o sin Meta conectada: como antes', async () => {
    for (const [data, metaConfig] of [
      [{}, undefined],
      [{ accountId: '0' }, undefined],
      [{ accountId: 'page-otra' }, null],
    ] as const) {
      const w = makeWorld({ metaConfig });
      await w.processor.handle(event({ ...data }));
      expect(w.prisma.socialComment.create).toHaveBeenCalled();
    }
  });
});

describe('CommentProcessor', () => {
  it('comentario con palabra clave: lead + DM solo texto con wa.me y ref + respuesta pública', async () => {
    const w = makeWorld();
    await w.processor.handle(event({}));
    expect(w.core.ensureLead).toHaveBeenCalledWith(
      expect.objectContaining({
        source: LeadChannel.FACEBOOK_COMMENT,
        propertyId: 'prop-1',
        assignedUserId: 'advisor-1',
      }),
    );
    const payload = (
      w.n8n.call.mock.calls[0] as unknown as [string, Record<string, string>]
    )[1];
    expect(payload.dmText).toContain('¡Hola, Juan!');
    expect(payload.dmText).toContain('https://wa.me/593999999999');
    expect(decodeURIComponent(payload.dmText)).toContain('ref FB-AB12C');
    expect(payload.dmText).not.toMatch(/maps|goo\.gl/i);
    expect(payload.publicReply).toBe('¡Te escribimos por interno!');
    expect(w.updates.at(-1)).toMatchObject({ status: CommentStatus.DM_SENT });
  });

  it('el mismo comentario dos veces (reintento de Meta) no se procesa de nuevo', async () => {
    const w = makeWorld({ duplicate: true });
    await expect(w.processor.handle(event({}))).resolves.toBe('IGNORED');
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('comentarios de más de 7 días: EXPIRED, sin DM (límite de Meta)', async () => {
    const w = makeWorld();
    await w.processor.handle(event({ createdTime: now - 8 * 86400 }));
    expect(w.updates.at(-1)).toMatchObject({ status: CommentStatus.EXPIRED });
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('sin palabra clave del post: NO_MATCH, sin lead', async () => {
    const w = makeWorld({
      match: {
        propertyId: null,
        socialPostId: null,
        keyword: null,
        via: null,
        ambiguousPropertyIds: [],
      },
    });
    await w.processor.handle(event({ text: 'qué bonito' }));
    expect(w.updates.at(-1)).toMatchObject({ status: CommentStatus.NO_MATCH });
    expect(w.core.ensureLead).not.toHaveBeenCalled();
  });

  it('respuesta automática desactivada en la publicación: crea el lead pero no responde', async () => {
    const w = makeWorld({
      post: {
        id: 'post-1',
        autoReplyEnabled: false,
        dmTemplate: null,
        publicReplyVariants: [],
      },
    });
    await w.processor.handle(event({}));
    expect(w.core.ensureLead).toHaveBeenCalled();
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('si falla el DM queda DM_FAILED con el motivo', async () => {
    const w = makeWorld({
      n8n: {
        ok: true,
        status: 200,
        data: { dm: { ok: false, error: '(#10) fuera de la ventana' } },
      },
    });
    await w.processor.handle(event({}));
    expect(w.updates.at(-1)).toMatchObject({
      status: CommentStatus.DM_FAILED,
      error: '(#10) fuera de la ventana',
    });
  });

  it('palabra ambigua en un post sin registrar: pregunta cuál y avisa al admin', async () => {
    const w = makeWorld({
      match: {
        propertyId: null,
        socialPostId: null,
        keyword: null,
        via: null,
        ambiguousPropertyIds: ['prop-1', 'prop-2'],
      },
    });
    await w.processor.handle(event({}));
    const payload = (
      w.n8n.call.mock.calls[0] as unknown as [string, Record<string, string>]
    )[1];
    expect(payload.dmText).toContain('¿Cuál te interesa?');
    expect(w.core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      null,
      'Comentario en una publicación sin registrar',
      expect.any(String),
      expect.anything(),
    );
  });

  it('TikTok: lead TK + respuesta PÚBLICA con @usuario y el código, sin DM ni enlaces', async () => {
    const w = makeWorld({
      post: {
        id: 'post-1',
        autoReplyEnabled: true,
        dmTemplate: null,
        publicReplyVariants: [
          '¡Hola, {usuario}! Escríbenos al WhatsApp del perfil con el código {ref_code}',
        ],
      },
    });
    w.core.ensureLead.mockResolvedValueOnce({
      lead: {
        id: 'lead-1',
        refCode: 'TK-AB12C',
        propertyId: 'prop-1',
        socialPostId: 'post-1',
        assignedUserId: 'advisor-1',
      },
      created: true,
    } as never);
    w.n8n.call.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { reply: { ok: true, id: 'r1' } },
    } as never);
    await w.processor.handle(
      event({
        platform: 'TIKTOK',
        postId: '7312345678901234567',
        authorName: 'ana.re',
      }),
    );
    expect(w.core.ensureLead).toHaveBeenCalledWith(
      expect.objectContaining({ source: LeadChannel.TIKTOK_COMMENT }),
    );
    const [flow, payload] = w.n8n.call.mock.calls[0] as unknown as [
      string,
      Record<string, string>,
    ];
    expect(flow).toBe('bre-13-responder-comentario-tiktok');
    expect(payload.text).toBe(
      '¡Hola, @ana.re! Escríbenos al WhatsApp del perfil con el código TK-AB12C',
    );
    expect(payload.text).not.toMatch(/https?:|wa.me/);
    expect(payload.videoId).toBe('7312345678901234567');
    expect(w.updates.at(-1)).toMatchObject({ status: CommentStatus.REPLIED });
  });
});

import { SharedPostService, sharedPostNote } from './shared-post.service';
import { extractSocialLinks, isShortLink, postKeys } from './utils/social-link';

const keys = (url: string) => [...postKeys(url)];
const CAPTION =
  'Hermoso terreno plano en venta en el sector El Ejemplo, 500 metros con todos los servicios básicos';

describe('enlaces de publicaciones', () => {
  it.each([
    [
      'https://www.facebook.com/reel/1234567890123456/?mibextid=abc',
      '1234567890123456',
    ],
    [
      'https://www.facebook.com/61550000000000/videos/titulo/1234567890123',
      '1234567890123',
    ],
    ['https://www.facebook.com/watch/?v=1234567890123', '1234567890123'],
    [
      'https://www.facebook.com/permalink.php?story_fbid=1234567890123&id=61550000000000',
      '1234567890123',
    ],
    [
      'https://www.facebook.com/pagina/photos/a.99999999999/1234567890123/',
      '1234567890123',
    ],
    [
      'https://www.facebook.com/groups/88888888888/posts/1234567890123/',
      '1234567890123',
    ],
    ['https://www.instagram.com/usuario/reel/DAbc_12-x/?igsh=zz', 'DAbc_12-x'],
    [
      'https://www.tiktok.com/@cuenta/video/7300000000000000000?_t=1',
      '7300000000000000000',
    ],
  ])('%s → %s', (url, id) => expect(keys(url)).toEqual([id]));

  it.each([
    'https://www.facebook.com/pagina',
    'https://www.facebook.com/61550000000000',
    'https://www.facebook.com/people/Nombre/61550000000000/',
    'https://www.instagram.com/usuario/',
    'https://www.tiktok.com/@cuenta',
    'https://ejemplo.com/reel/1234567890123',
  ])('%s no es una publicación', (url) => {
    expect(keys(url)).toEqual([]);
    expect(extractSocialLinks([url])).toEqual([]);
  });

  it('extrae el enlace del texto, sin puntuación y sin envoltorio', () => {
    const wrapped = `https://l.facebook.com/l.php?u=${encodeURIComponent('https://www.facebook.com/reel/1234567890123/')}&h=x`;
    expect(extractSocialLinks([`Precio de esta? (${wrapped}).`, null])).toEqual(
      [
        {
          platform: 'FACEBOOK',
          url: 'https://www.facebook.com/reel/1234567890123/',
        },
      ],
    );
    expect(
      extractSocialLinks(['m.facebook.com/reel/1234567890123, gracias'])[0].url,
    ).toBe('https://m.facebook.com/reel/1234567890123');
  });

  it('reconoce los enlaces cortos', () => {
    for (const u of [
      'https://www.facebook.com/share/r/AbC123/',
      'https://fb.watch/abc/',
      'https://vm.tiktok.com/ZM1/',
    ])
      expect(isShortLink(u)).toBe(true);
    expect(isShortLink('https://www.facebook.com/reel/1234567890123')).toBe(
      false,
    );
  });
});

describe('SharedPostService', () => {
  type Post = {
    id: string;
    propertyId: string;
    externalPostId: string | null;
    permalink: string | null;
  };
  const build = (
    opts: {
      posts?: Post[];
      properties?: object[];
      comment?: object | null;
      n8n?: jest.Mock | null;
    } = {},
  ) => {
    const posts = opts.posts ?? [];
    const prisma = {
      socialPost: {
        findMany: jest.fn(async () => posts),
        findFirst: jest.fn(
          async ({ where }: { where: { externalPostId: string } }) =>
            posts.find((p) => p.externalPostId === where.externalPostId) ??
            null,
        ),
      },
      property: { findMany: jest.fn(async () => opts.properties ?? []) },
      socialComment: { findFirst: jest.fn(async () => opts.comment ?? null) },
    };
    const call =
      opts.n8n ??
      jest.fn(async () => ({ ok: true, data: { found: false, posts: [] } }));
    const service = new SharedPostService(
      prisma as never,
      { enabled: opts.n8n !== null, call } as never,
    );
    return { service, call, prisma };
  };
  const post = (over: Partial<Post> = {}): Post => ({
    id: 'sp-1',
    propertyId: 'prop-1',
    externalPostId: '61550000000000_1234567890123',
    permalink: 'https://www.facebook.com/reel/9876543210987/',
    ...over,
  });
  afterEach(() => jest.restoreAllMocks());

  it('un mensaje sin publicación no hace nada', async () => {
    const { service, prisma } = build();
    await expect(
      service.identify({ text: 'Buen día, precio por favor' }),
    ).resolves.toBeNull();
    await expect(
      service.identify({
        attachments: [
          { fileType: 'image', url: 'https://cdn.ejemplo.com/a.jpg' },
        ],
      }),
    ).resolves.toBeNull();
    expect(prisma.socialPost.findMany).not.toHaveBeenCalled();
  });

  it('reel compartido como tarjeta: identifica la propiedad sin llamar a n8n', async () => {
    const { service, call } = build({ posts: [post()] });
    await expect(
      service.identify({
        text: 'Buen día precio',
        attachments: [
          {
            fileType: 'ig_reel',
            url: 'https://www.facebook.com/reel/9876543210987/?s=1',
          },
        ],
      }),
    ).resolves.toMatchObject({
      propertyId: 'prop-1',
      socialPostId: 'sp-1',
      via: 'enlace',
    });
    expect(call).not.toHaveBeenCalled();
  });

  it('dos publicaciones de la misma página no se confunden', async () => {
    const { service } = build({
      posts: [
        post({
          id: 'a',
          propertyId: 'A',
          externalPostId: '61550000000000_1111111111111',
          permalink: null,
        }),
        post({
          id: 'b',
          propertyId: 'B',
          externalPostId: '61550000000000_2222222222222',
          permalink: null,
        }),
      ],
    });
    await expect(
      service.identify({
        text: 'https://www.facebook.com/permalink.php?story_fbid=2222222222222&id=61550000000000',
      }),
    ).resolves.toMatchObject({ propertyId: 'B' });
  });

  it('usa el link de la ficha; si está en dos propiedades, no adivina', async () => {
    const row = (id: string) => ({
      id,
      facebookUrl: 'https://www.facebook.com/reel/1234567890123',
      instagramUrl: null,
      tiktokUrl: null,
    });
    const text = 'https://www.facebook.com/reel/1234567890123/';
    await expect(
      build({ properties: [row('p1')] }).service.identify({ text }),
    ).resolves.toMatchObject({ propertyId: 'p1' });
    await expect(
      build({ properties: [row('p1'), row('p2')] }).service.identify({ text }),
    ).resolves.toMatchObject({
      propertyId: null,
    });
  });

  it('si el id del enlace es otro, la página conectada lo relaciona (con una URL de un solo id)', async () => {
    const n8n = jest.fn(async () => ({
      ok: true,
      data: {
        found: true,
        post: {
          externalPostId: '61550000000000_1234567890123',
          permalink: null,
          text: 'x',
        },
      },
    }));
    const { service } = build({ posts: [post({ permalink: null })], n8n });
    await expect(
      service.identify({
        text: 'https://www.facebook.com/watch/?v=5555555555555',
      }),
    ).resolves.toMatchObject({
      propertyId: 'prop-1',
      via: 'pagina',
    });
    expect(n8n).toHaveBeenCalledWith(
      'bre-15-listar-publicaciones',
      {
        action: 'resolve',
        platform: 'FACEBOOK',
        url: 'https://www.facebook.com/5555555555555',
      },
      expect.any(Number),
    );
  });

  describe('por el texto de la publicación', () => {
    const url = 'https://www.facebook.com/pagina/posts/pfbid0AbCdEfGhIjKlMn';
    const list = (texts: string[]) =>
      jest.fn(async () => ({
        ok: true,
        data: {
          posts: texts.map((text, i) => ({
            externalPostId: `61550000000000_123456789012${3 + i}`,
            permalink: null,
            text,
          })),
        },
      }));

    it('identifica si solo una publicación tiene ese texto', async () => {
      const { service } = build({
        posts: [post()],
        n8n: list([CAPTION, 'Otra publicación distinta']),
      });
      await expect(
        service.identify({
          attachments: [{ fileType: 'fallback', url, title: CAPTION }],
        }),
      ).resolves.toMatchObject({
        propertyId: 'prop-1',
        via: 'titulo',
      });
    });

    it('no adivina si el texto se repite o es corto', async () => {
      const repeated = build({
        posts: [post()],
        n8n: list([CAPTION, CAPTION]),
      });
      await expect(
        repeated.service.identify({
          attachments: [{ fileType: 'fallback', url, title: CAPTION }],
        }),
      ).resolves.toMatchObject({ propertyId: null, title: CAPTION });
      const short = build({ posts: [post()], n8n: list(['Terreno en venta']) });
      await expect(
        short.service.identify({
          attachments: [
            { fileType: 'fallback', url, title: 'Terreno en venta' },
          ],
        }),
      ).resolves.toMatchObject({ propertyId: null });
      expect(short.call).not.toHaveBeenCalled();
    });
  });

  describe('enlaces cortos', () => {
    const redirect = (location: string | null) =>
      ({
        headers: new Headers(location ? { location } : {}),
        body: null,
      }) as unknown as Response;

    it('sigue la redirección hasta la publicación', async () => {
      const spy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
          redirect(
            'https://www.facebook.com/login/?next=' +
              encodeURIComponent(
                'https://www.facebook.com/reel/9876543210987/',
              ),
          ),
        );
      const { service } = build({ posts: [post()] });
      await expect(
        service.identify({ text: 'https://www.facebook.com/share/r/AbC123/' }),
      ).resolves.toMatchObject({
        propertyId: 'prop-1',
      });
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('nunca visita un dominio ajeno', async () => {
      const spy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(redirect('http://169.254.169.254/latest'));
      const { service } = build({ posts: [post()] });
      await expect(
        service.identify({ text: 'https://fb.watch/abc/' }),
      ).resolves.toMatchObject({ propertyId: null });
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  it('un fallo no frena el mensaje: queda sin identificar', async () => {
    const { service } = build({
      n8n: jest.fn(async () => Promise.reject(new Error('caído'))),
    });
    await expect(
      service.identify({ text: 'https://www.facebook.com/reel/1234567890123' }),
    ).resolves.toMatchObject({
      propertyId: null,
    });
  });

  it('Instagram sin enlace: se sabe que compartió una publicación, no cuál', async () => {
    await expect(
      build().service.identify({
        attachments: [
          { fileType: 'ig_post', url: 'https://lookaside.fbsbx.com/x' },
        ],
      }),
    ).resolves.toMatchObject({ url: null, propertyId: null });
  });

  it('recupera la propiedad del comentario reciente, tenga o no palabra clave', async () => {
    const direct = build({
      comment: {
        propertyId: 'prop-9',
        socialPostId: 'sp-9',
        externalPostId: 'x',
      },
    });
    await expect(
      direct.service.fromRecentComment('FACEBOOK', '555'),
    ).resolves.toEqual({ propertyId: 'prop-9', socialPostId: 'sp-9' });
    const noMatch = build({
      posts: [post()],
      comment: {
        propertyId: null,
        socialPostId: null,
        externalPostId: post().externalPostId,
      },
    });
    await expect(
      noMatch.service.fromRecentComment('FACEBOOK', '555'),
    ).resolves.toEqual({ propertyId: 'prop-1', socialPostId: 'sp-1' });
    await expect(
      build().service.fromRecentComment('FACEBOOK', '555'),
    ).resolves.toBeNull();
  });
});

describe('sharedPostNote', () => {
  const mark = (propertyId: string | null, title: string | null = null) => [
    { type: 'image' },
    { type: 'publicacion', url: null, title, propertyId },
  ];
  it('distingue la propiedad de interés, otra propiedad y una sin identificar', () => {
    expect(sharedPostNote(mark('p1'), 'p1')).toContain(
      'de la Propiedad de interés]',
    );
    expect(sharedPostNote(mark('p1'), 'p2')).toContain('de otra propiedad');
    expect(sharedPostNote(mark(null, 'Terreno\nplano'), 'p1')).toContain(
      'NO pudo asociar con una propiedad. Texto de la publicación: "Terreno plano"',
    );
    expect(sharedPostNote([{ type: 'image' }], 'p1')).toBe('');
    expect(sharedPostNote(null, null)).toBe('');
  });
});

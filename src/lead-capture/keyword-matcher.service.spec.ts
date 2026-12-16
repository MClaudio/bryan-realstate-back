import { PostSourceType, SocialPlatform, WhatsappLineCode } from '@prisma/client';
import {
  containsKeyword,
  KeywordMatcherService,
  normalizeForKeyword,
} from './keyword-matcher.service';

const post = (over: Record<string, unknown>) => ({
  id: 'post',
  platform: SocialPlatform.FACEBOOK,
  sourceType: PostSourceType.POST,
  waChannel: null,
  externalPostId: 'x',
  propertyId: 'prop',
  keywords: ['gualaceo'],
  matchAnyComment: false,
  isActive: true,
  startsAt: null,
  endsAt: null,
  ...over,
});

const makePrisma = (posts: ReturnType<typeof post>[], properties: unknown[] = []) => ({
  socialPost: {
    findUnique: jest.fn(async ({ where }: any) => {
      const { platform, externalPostId } = where.platform_externalPostId;
      return posts.find((p) => p.platform === platform && p.externalPostId === externalPostId) ?? null;
    }),
    findMany: jest.fn(async () => posts.filter((p) => (p.sourceType as string) === PostSourceType.WA_KEYWORD)),
  },
  property: { findMany: jest.fn(async () => properties) },
});

describe('normalización de palabras clave', () => {
  it('ignora tildes, mayúsculas y signos, y exige palabra completa', () => {
    const t = normalizeForKeyword('¡¡GUALACÉO!! info por favor');
    expect(t).toBe('gualaceo info por favor');
    expect(containsKeyword(t, 'Gualaceo')).toBe(true);
    expect(containsKeyword(normalizeForKeyword('gualaceoso'), 'gualaceo')).toBe(false);
    expect(containsKeyword(normalizeForKeyword('terreno en Paute centro'), 'paute centro')).toBe(true);
  });
});

describe('KeywordMatcherService.matchComment', () => {
  const postA = post({ id: 'A', externalPostId: 'post-A', propertyId: 'COD-123' });
  const postB = post({ id: 'B', externalPostId: 'post-B', propertyId: 'COD-140' });

  it('la misma palabra en dos posts: decide el post, no la palabra', async () => {
    const m = new KeywordMatcherService(makePrisma([postA, postB]) as never);
    await expect(m.matchComment(SocialPlatform.FACEBOOK, 'post-A', 'Gualaceo!')).resolves.toMatchObject({
      propertyId: 'COD-123',
      socialPostId: 'A',
      via: 'post_keyword',
    });
    await expect(m.matchComment(SocialPlatform.FACEBOOK, 'post-B', 'gualaceo')).resolves.toMatchObject({
      propertyId: 'COD-140',
      socialPostId: 'B',
    });
  });

  it('en un post registrado, una palabra que no es la suya no hace match', async () => {
    const m = new KeywordMatcherService(
      makePrisma([post({ id: 'C', externalPostId: 'post-C', keywords: ['paute'] })]) as never,
    );
    await expect(m.matchComment(SocialPlatform.FACEBOOK, 'post-C', 'gualaceo')).resolves.toMatchObject({
      propertyId: null,
      via: null,
    });
  });

  it('match_any_comment responde aunque no traiga la palabra', async () => {
    const m = new KeywordMatcherService(
      makePrisma([post({ id: 'D', externalPostId: 'post-D', matchAnyComment: true })]) as never,
    );
    await expect(m.matchComment(SocialPlatform.FACEBOOK, 'post-D', 'precio?')).resolves.toMatchObject({
      propertyId: 'prop',
      via: 'post_any_comment',
    });
  });

  it('post vencido o inactivo: no responde', async () => {
    const m = new KeywordMatcherService(
      makePrisma([post({ externalPostId: 'old', endsAt: new Date('2020-01-01') })]) as never,
    );
    await expect(m.matchComment(SocialPlatform.FACEBOOK, 'old', 'gualaceo')).resolves.toMatchObject({
      propertyId: null,
    });
  });

  it('post sin registrar + palabra global de 2 propiedades: ambiguo, no adivina', async () => {
    const m = new KeywordMatcherService(
      makePrisma([], [
        { id: 'p1', code: 'P-001', keywords: [{ keyword: 'gualaceo' }] },
        { id: 'p2', code: 'P-002', keywords: [{ keyword: 'gualaceo' }] },
      ]) as never,
    );
    const res = await m.matchComment(SocialPlatform.INSTAGRAM, 'nuevo', 'gualaceo');
    expect(res.propertyId).toBeNull();
    expect(res.ambiguousPropertyIds.sort()).toEqual(['p1', 'p2']);
  });

  it('el código de propiedad escrito gana sobre la palabra global', async () => {
    const m = new KeywordMatcherService(
      makePrisma([], [
        { id: 'p1', code: 'P-001', keywords: [{ keyword: 'gualaceo' }] },
        { id: 'p2', code: 'P-002', keywords: [{ keyword: 'gualaceo' }] },
      ]) as never,
    );
    await expect(m.matchComment(SocialPlatform.INSTAGRAM, null, 'info del p-002 en gualaceo')).resolves.toMatchObject({
      propertyId: 'p2',
      via: 'property_code',
    });
  });
});

describe('KeywordMatcherService.matchWhatsApp', () => {
  it('respuesta a un estado registrado', async () => {
    const status = post({
      id: 'S',
      platform: SocialPlatform.WHATSAPP,
      sourceType: PostSourceType.WA_STATUS,
      externalPostId: 'stanza-1',
      propertyId: 'P-STATUS',
    });
    const m = new KeywordMatcherService(makePrisma([status]) as never);
    await expect(
      m.matchWhatsApp({ lineCode: WhatsappLineCode.ASESOR, text: 'gualaceo', quotedStanzaId: 'stanza-1' }),
    ).resolves.toMatchObject({ propertyId: 'P-STATUS', via: 'status' });
  });

  it('difusión por palabra clave de una sola propiedad', async () => {
    const wa = post({
      id: 'W',
      platform: SocialPlatform.WHATSAPP,
      sourceType: PostSourceType.WA_KEYWORD,
      externalPostId: null,
      propertyId: 'P-WA',
      keywords: ['chordeleg'],
    });
    const m = new KeywordMatcherService(makePrisma([wa]) as never);
    await expect(
      m.matchWhatsApp({ lineCode: WhatsappLineCode.EMPRESA, text: 'Hola! CHORDELEG' }),
    ).resolves.toMatchObject({ propertyId: 'P-WA', via: 'wa_keyword' });
  });
});

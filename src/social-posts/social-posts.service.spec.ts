import { BadRequestException } from '@nestjs/common';
import { PostSourceType, SocialPlatform } from '@prisma/client';
import { normalizePermalink, SocialPostsService } from './social-posts.service';

const makeService = (n8nResult: unknown = { ok: true, data: { found: true, post: { externalPostId: '123_456', permalink: 'https://www.facebook.com/brian/posts/pfbid0abc' } } }) => {
  const prisma = {
    property: { findFirst: jest.fn(async () => ({ id: 'p1' })) },
    socialPost: { create: jest.fn(async ({ data }: { data: unknown }) => data) },
  };
  const n8n = { call: jest.fn(async () => n8nResult) };
  return { service: new SocialPostsService(prisma as never, n8n as never, {} as never), prisma, n8n };
};

describe('SocialPostsService.resolvePost', () => {
  it('TikTok: saca el id del video de la URL, sin llamar a n8n', async () => {
    const { service, n8n } = makeService();
    await expect(
      service.resolvePost(SocialPlatform.TIKTOK, PostSourceType.VIDEO, 'https://www.tiktok.com/@brianre/video/7312345678901234567?is_from_webapp=1'),
    ).resolves.toEqual({ externalPostId: '7312345678901234567', permalink: 'https://www.tiktok.com/@brianre/video/7312345678901234567' });
    expect(n8n.call).not.toHaveBeenCalled();
  });

  it('rechaza URLs de otro dominio', async () => {
    const { service } = makeService();
    await expect(
      service.resolvePost(SocialPlatform.FACEBOOK, PostSourceType.POST, 'https://evil.com/facebook.com/posts/1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('Facebook/Instagram: resuelve el id buscando el permalink en la página (BRE-15)', async () => {
    const { service, n8n } = makeService();
    await expect(
      service.resolvePost(SocialPlatform.FACEBOOK, PostSourceType.POST, 'https://www.facebook.com/brian/posts/pfbid0abc'),
    ).resolves.toEqual({ externalPostId: '123_456', permalink: 'https://www.facebook.com/brian/posts/pfbid0abc' });
    expect(n8n.call).toHaveBeenCalledWith('bre-15-listar-publicaciones', expect.objectContaining({ action: 'resolve' }), 30000);
  });

  it('error claro si el post no está en la página conectada', async () => {
    const { service } = makeService({ ok: true, data: { found: false } });
    await expect(
      service.resolvePost(SocialPlatform.INSTAGRAM, PostSourceType.POST, 'https://www.instagram.com/p/Abc123/'),
    ).rejects.toThrow(/No encontramos esta publicación/);
  });

  it('acepta el id manual (avanzado) sin consultar Meta', async () => {
    const { service, n8n } = makeService();
    await expect(
      service.resolvePost(SocialPlatform.FACEBOOK, PostSourceType.POST, undefined, '999_111'),
    ).resolves.toEqual({ externalPostId: '999_111', permalink: null });
    expect(n8n.call).not.toHaveBeenCalled();
  });
});

describe('SocialPostsService.create', () => {
  it('normaliza palabras clave y rechaza plantillas con enlaces', async () => {
    const { service, prisma } = makeService();
    await expect(
      service.create({ platform: SocialPlatform.FACEBOOK, propertyId: 'p1', externalPostId: '1_2', keywords: ['x'], dmTemplate: 'Fotos: https://x.com' } as never, null),
    ).rejects.toThrow(/no puede tener enlaces/);
    await service.create({ platform: SocialPlatform.FACEBOOK, propertyId: 'p1', externalPostId: '1_2', keywords: ['¡GUALACÉO!', 'gualaceo', 'Paute Centro'] } as never, null);
    expect(prisma.socialPost.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ keywords: ['gualaceo', 'paute centro'], sourceType: PostSourceType.POST }) }),
    );
  });

  it('exige palabra clave o "responder a cualquier comentario"', async () => {
    const { service } = makeService();
    await expect(
      service.create({ platform: SocialPlatform.FACEBOOK, propertyId: 'p1', externalPostId: '1_2', keywords: [] } as never, null),
    ).rejects.toThrow(/al menos una palabra clave/);
  });
});

describe('normalizePermalink', () => {
  it('ignora www, query y barra final', () => {
    expect(normalizePermalink('https://www.instagram.com/p/AbC123/?igsh=x')).toBe(normalizePermalink('https://instagram.com/p/AbC123'));
  });
});

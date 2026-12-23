import { Injectable, Logger } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeForKeyword } from './keyword-matcher.service';
import {
  extractSocialLinks,
  isShortLink,
  postKeys,
  SocialLink,
  socialPlatformOf,
  unwrapUrl,
} from './utils/social-link';

/** Publicación que el cliente compartió en el chat (enlace pegado, reel o post reenviado). */
export interface SharedPost {
  url: string | null;
  platform: SocialPlatform | null;
  title: string | null;
  /** null: es una publicación, pero no se sabe de qué propiedad. */
  propertyId: string | null;
  socialPostId: string | null;
  via: 'enlace' | 'pagina' | 'titulo' | null;
}

export interface SharedPostInput {
  text?: string | null;
  attachments?: {
    fileType?: string | null;
    url?: string | null;
    title?: string | null;
  }[];
}

/** Marca que se guarda en `messages.attachments` para que el agente sepa qué publicación compartió el cliente. */
export const SHARED_POST_TYPE = 'publicacion';

interface RecentPost {
  externalPostId: string;
  permalink: string | null;
  text: string | null;
}

interface Candidate {
  propertyId: string;
  socialPostId: string | null;
  keys: Set<string>;
}

type Match = Pick<SharedPost, 'propertyId' | 'socialPostId'>;

const SHARE_TYPES = new Set(['ig_post', 'ig_reel', 'share']);
/** Un título corto ("Terreno en venta") sirve para varias publicaciones: no identifica a ninguna. */
const MIN_TITLE = 40;
const N8N_TIMEOUT_MS = 15_000;
const COMMENT_LOOKBACK_DAYS = 30;

/**
 * Reconoce la publicación de Facebook, Instagram o TikTok que un cliente comparte en un chat y la asocia con su
 * propiedad (Publicaciones registradas, o los links de redes de la ficha). Si no hay certeza devuelve
 * `propertyId: null`: el agente pregunta, no adivina. Nunca lanza: un fallo aquí no debe frenar el mensaje.
 */
@Injectable()
export class SharedPostService {
  private readonly logger = new Logger(SharedPostService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClientService,
  ) {}

  /** null = el mensaje no comparte ninguna publicación. */
  async identify(input: SharedPostInput): Promise<SharedPost | null> {
    const attachments = input.attachments ?? [];
    const links = extractSocialLinks([
      input.text,
      ...attachments.map((a) => a.url),
    ]);
    const title = attachments.map((a) => a.title?.trim()).find(Boolean) ?? null;
    if (!links.length) {
      // Instagram entrega la foto o el video de la publicación, no su enlace.
      const shared = attachments.some((a) =>
        SHARE_TYPES.has(String(a.fileType ?? '')),
      );
      return shared
        ? {
            url: null,
            platform: null,
            title,
            propertyId: null,
            socialPostId: null,
            via: null,
          }
        : null;
    }

    let unresolved: SharedPost | null = null;
    for (const link of links.slice(0, 3)) {
      try {
        const found = await this.resolve(link, title);
        if (found.propertyId) return found;
        unresolved ??= found;
      } catch (error) {
        this.logger.warn(
          `No se pudo identificar la publicación: ${error instanceof Error ? error.message : error}`,
        );
        unresolved ??= {
          ...link,
          title,
          propertyId: null,
          socialPostId: null,
          via: null,
        };
      }
    }
    return unresolved;
  }

  /**
   * Facebook abre un chat cuando alguien comenta: si esa persona escribe después, su comentario dice de qué
   * publicación habla (aunque no tuviera la palabra clave). Solo comentarios recientes de esa misma cuenta.
   */
  async fromRecentComment(
    platform: SocialPlatform,
    authorExternalId: string,
  ): Promise<Match | null> {
    const comment = await this.prisma.socialComment.findFirst({
      where: {
        platform,
        authorExternalId,
        commentedAt: {
          gte: new Date(Date.now() - COMMENT_LOOKBACK_DAYS * 86_400_000),
        },
      },
      orderBy: { commentedAt: 'desc' },
      select: { propertyId: true, socialPostId: true, externalPostId: true },
    });
    if (!comment) return null;
    if (comment.propertyId)
      return {
        propertyId: comment.propertyId,
        socialPostId: comment.socialPostId,
      };
    return comment.externalPostId
      ? this.byExternalId(platform, comment.externalPostId)
      : null;
  }

  private async resolve(
    link: SocialLink,
    title: string | null,
  ): Promise<SharedPost> {
    const base: SharedPost = {
      ...link,
      title,
      propertyId: null,
      socialPostId: null,
      via: null,
    };
    const candidates = await this.candidates(link.platform);

    const url = isShortLink(link.url) ? await this.expand(link.url) : link.url;
    const keys = postKeys(url);
    const local = this.matchLocal(candidates, keys);
    if (local) return { ...base, ...local, via: 'enlace' };
    if (link.platform === SocialPlatform.TIKTOK || !this.n8n.enabled)
      return base;

    // El enlace de un reel o una foto trae otro id que el de la publicación: la página conectada los relaciona.
    const canonical = this.canonicalUrl(link.platform, url, keys);
    if (canonical) {
      const res = await this.n8n.call<{ found?: boolean; post?: RecentPost }>(
        'bre-15-listar-publicaciones',
        { action: 'resolve', platform: link.platform, url: canonical },
        N8N_TIMEOUT_MS,
      );
      const post = res.ok && res.data?.found ? res.data.post : undefined;
      if (post?.externalPostId) {
        const match =
          (await this.byExternalId(link.platform, post.externalPostId)) ??
          this.matchLocal(candidates, postKeys(post.permalink));
        return {
          ...base,
          title: title ?? post.text,
          ...(match ? { ...match, via: 'pagina' as const } : {}),
        };
      }
    }

    // Los enlaces "pfbid…" de Facebook cambian en cada copia: queda el título, que es el texto de la publicación.
    const wanted = normalizeForKeyword(title);
    if (wanted.length < MIN_TITLE) return base;
    const list = await this.n8n.call<{ posts?: RecentPost[] }>(
      'bre-15-listar-publicaciones',
      { action: 'list', platform: link.platform },
      N8N_TIMEOUT_MS,
    );
    const same = (list.data?.posts ?? []).filter((p) => {
      const text = normalizeForKeyword(p.text);
      const length = Math.min(text.length, wanted.length);
      return (
        length >= MIN_TITLE && text.slice(0, length) === wanted.slice(0, length)
      );
    });
    if (same.length !== 1) return base;
    const match = await this.byExternalId(
      link.platform,
      same[0].externalPostId,
    );
    return match ? { ...base, ...match, via: 'titulo' } : base;
  }

  /** La publicación define la propiedad aunque su respuesta automática esté apagada o haya vencido. */
  private async byExternalId(
    platform: SocialPlatform,
    externalPostId: string,
  ): Promise<Match | null> {
    const post = await this.prisma.socialPost.findFirst({
      where: { platform, externalPostId, property: { deletedAt: null } },
      select: { id: true, propertyId: true },
    });
    return post?.propertyId
      ? { propertyId: post.propertyId, socialPostId: post.id }
      : null;
  }

  private async candidates(platform: SocialPlatform): Promise<Candidate[]> {
    const field =
      platform === 'INSTAGRAM'
        ? 'instagramUrl'
        : platform === 'TIKTOK'
          ? 'tiktokUrl'
          : 'facebookUrl';
    const [posts, properties] = await Promise.all([
      this.prisma.socialPost.findMany({
        where: { platform, property: { deletedAt: null } },
        select: {
          id: true,
          propertyId: true,
          externalPostId: true,
          permalink: true,
        },
      }),
      this.prisma.property.findMany({
        where: { deletedAt: null, [field]: { not: null } },
        select: {
          id: true,
          facebookUrl: true,
          instagramUrl: true,
          tiktokUrl: true,
        },
      }),
    ]);
    return [
      ...posts.map((p) => {
        const keys = postKeys(p.permalink);
        // Facebook: "<página>_<publicación>". El id de la página es el mismo en todas: no cuenta.
        const id = p.externalPostId?.split('_').pop();
        if (id) keys.add(id);
        return { propertyId: p.propertyId as string, socialPostId: p.id, keys };
      }),
      ...properties.map((p) => ({
        propertyId: p.id,
        socialPostId: null,
        keys: postKeys(p[field]),
      })),
    ];
  }

  private matchLocal(candidates: Candidate[], keys: Set<string>): Match | null {
    const hits = candidates.filter((c) => [...keys].some((k) => c.keys.has(k)));
    // Las publicaciones registradas mandan sobre el link escrito en la ficha.
    const registered = hits.filter((h) => h.socialPostId);
    const pool = registered.length ? registered : hits;
    if (new Set(pool.map((h) => h.propertyId)).size !== 1) return null;
    return {
      propertyId: pool[0].propertyId,
      socialPostId: pool[0].socialPostId,
    };
  }

  /** URL con un solo identificador, para que BRE-15 no la confunda con otra publicación de la misma ruta. */
  private canonicalUrl(
    platform: SocialPlatform,
    url: string,
    keys: Set<string>,
  ): string | null {
    if (platform === SocialPlatform.INSTAGRAM) {
      const code = [...keys][0];
      return code
        ? `https://www.instagram.com/${/\/reels?\//.test(url) ? 'reel' : 'p'}/${code}/`
        : null;
    }
    const id = [...keys].find((k) => /^\d+$/.test(k));
    return id ? `https://www.facebook.com/${id}` : null;
  }

  /**
   * Sigue las redirecciones de un enlace corto (facebook.com/share/…, fb.watch, vm.tiktok.com). Solo visita
   * dominios de Facebook, Instagram y TikTok por https: la URL la escribe el cliente.
   */
  private async expand(url: string): Promise<string> {
    let current = url;
    for (let hop = 0; hop < 4; hop += 1) {
      const parsed = new URL(current);
      if (
        parsed.protocol !== 'https:' ||
        parsed.port ||
        !socialPlatformOf(current)
      )
        break;
      const res = await fetch(current, {
        redirect: 'manual',
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(5000),
      });
      await res.body?.cancel().catch(() => undefined);
      const location = res.headers.get('location');
      if (!location) break;
      const next = unwrapUrl(new URL(location, current).toString());
      if (!socialPlatformOf(next)) break;
      current = next;
      if (postKeys(current).size) break;
    }
    return current;
  }
}

/** Nota para el agente junto al mensaje en el que el cliente compartió una publicación. */
export const sharedPostNote = (
  attachments: unknown,
  currentPropertyId: string | null,
): string => {
  if (!Array.isArray(attachments)) return '';
  const shared = (
    attachments as {
      type?: string;
      title?: string | null;
      propertyId?: string | null;
    }[]
  ).find((a) => a?.type === SHARED_POST_TYPE);
  if (!shared) return '';
  if (shared.propertyId) {
    return shared.propertyId === currentPropertyId
      ? ' [Compartió nuestra publicación de la Propiedad de interés]'
      : ' [Compartió nuestra publicación de otra propiedad, distinta de la Propiedad de interés actual]';
  }
  const title = shared.title?.replace(/\s+/g, ' ').trim().slice(0, 280);
  return ` [Compartió una publicación que el sistema NO pudo asociar con una propiedad${title ? `. Texto de la publicación: "${title}"` : ''}]`;
};

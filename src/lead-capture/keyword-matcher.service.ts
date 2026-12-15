import { Injectable } from '@nestjs/common';
import {
  PostSourceType,
  Prisma,
  PropertyStatus,
  SocialPlatform,
  SocialPost,
  WhatsappLineCode,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeText } from '../recommendations/text-utils';

export type MatchVia =
  | 'post_keyword'
  | 'post_any_comment'
  | 'ctwa'
  | 'status'
  | 'wa_keyword'
  | 'property_keyword'
  | 'property_code';

export interface KeywordMatch {
  propertyId: string | null;
  socialPostId: string | null;
  keyword: string | null;
  via: MatchVia | null;
  /** Varias propiedades comparten la palabra global y el post no está registrado: no se adivina. */
  ambiguousPropertyIds: string[];
}

const NO_MATCH: KeywordMatch = {
  propertyId: null,
  socialPostId: null,
  keyword: null,
  via: null,
  ambiguousPropertyIds: [],
};

/** Propiedades que el agente puede ofrecer: públicas, en venta, activas y con bot habilitado. */
export const OFFERABLE_PROPERTY: Prisma.PropertyWhereInput = {
  isPublic: true,
  isActive: true,
  deletedAt: null,
  botEnabled: true,
  status: PropertyStatus.Nuevo,
};

/** Minúsculas, sin tildes y sin signos: "¡Gualaceo!!" → "gualaceo". */
export const normalizeForKeyword = (value: string | null | undefined): string =>
  normalizeText(value ?? '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** true si la palabra (o frase) clave aparece completa dentro del texto normalizado. */
export const containsKeyword = (normalizedText: string, keyword: string): boolean => {
  const kw = normalizeForKeyword(keyword);
  if (!kw) return false;
  return ` ${normalizedText} `.includes(` ${kw} `);
};

const isLive = (post: SocialPost, now: Date): boolean =>
  post.isActive &&
  (!post.startsAt || post.startsAt <= now) &&
  (!post.endsAt || post.endsAt >= now);

/**
 * Decide de qué propiedad habla un comentario o un mensaje con palabra clave.
 * Regla clave: **la propiedad la define el post** (plataforma + id), no la palabra. La misma palabra
 * puede repetirse en posts distintos. Las palabras globales solo se usan si no hay post registrado.
 */
@Injectable()
export class KeywordMatcherService {
  constructor(private readonly prisma: PrismaService) {}

  /** Comentario en un post de Facebook, Instagram o TikTok. */
  async matchComment(
    platform: SocialPlatform,
    externalPostId: string | null,
    text: string,
  ): Promise<KeywordMatch> {
    const normalized = normalizeForKeyword(text);
    const now = new Date();
    if (externalPostId) {
      const post = await this.prisma.socialPost.findUnique({
        where: { platform_externalPostId: { platform, externalPostId } },
      });
      if (post) {
        if (!isLive(post, now) || !post.propertyId) return NO_MATCH;
        const keyword = post.keywords.find((k) => containsKeyword(normalized, k));
        if (keyword) {
          return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, keyword, via: 'post_keyword' };
        }
        if (post.matchAnyComment) {
          return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, via: 'post_any_comment' };
        }
        // El post está registrado pero el texto no trae SU palabra: no se cruza con otros posts.
        return NO_MATCH;
      }
    }
    return this.matchGlobal(normalized);
  }

  /** Mensaje de WhatsApp: anuncio CTWA > respuesta a estado > difusión por palabra > global. */
  async matchWhatsApp(input: {
    lineCode: WhatsappLineCode;
    text: string;
    quotedStanzaId?: string | null;
    referralSourceId?: string | null;
  }): Promise<KeywordMatch> {
    const normalized = normalizeForKeyword(input.text);
    const now = new Date();

    const byExternalId = async (sourceType: PostSourceType, externalPostId: string) => {
      const post = await this.prisma.socialPost.findUnique({
        where: {
          platform_externalPostId: { platform: SocialPlatform.WHATSAPP, externalPostId },
        },
      });
      return post && post.sourceType === sourceType && isLive(post, now) && post.propertyId
        ? post
        : null;
    };

    if (input.referralSourceId) {
      const post = await byExternalId(PostSourceType.WA_CTWA_AD, input.referralSourceId);
      if (post) return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, via: 'ctwa' };
    }
    if (input.quotedStanzaId) {
      const post = await byExternalId(PostSourceType.WA_STATUS, input.quotedStanzaId);
      if (post) {
        const keyword = post.keywords.find((k) => containsKeyword(normalized, k)) ?? null;
        if (keyword || post.matchAnyComment) {
          return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, keyword, via: 'status' };
        }
      }
    }

    if (normalized) {
      const campaigns = await this.prisma.socialPost.findMany({
        where: {
          platform: SocialPlatform.WHATSAPP,
          sourceType: PostSourceType.WA_KEYWORD,
          isActive: true,
          propertyId: { not: null },
          OR: [{ waChannel: null }, { waChannel: input.lineCode }],
        },
      });
      const hits = campaigns
        .filter((p) => isLive(p, now))
        .map((p) => ({ post: p, keyword: p.keywords.find((k) => containsKeyword(normalized, k)) }))
        .filter((h): h is { post: SocialPost; keyword: string } => !!h.keyword);
      const distinct = [...new Set(hits.map((h) => h.post.propertyId as string))];
      if (distinct.length === 1) {
        const hit = hits[0];
        return { ...NO_MATCH, propertyId: hit.post.propertyId, socialPostId: hit.post.id, keyword: hit.keyword, via: 'wa_keyword' };
      }
      if (distinct.length > 1) return { ...NO_MATCH, ambiguousPropertyIds: distinct };
    }

    return this.matchGlobal(normalized);
  }

  /** Código de propiedad escrito ("P-001") o palabra clave global de una propiedad ofertable. */
  private async matchGlobal(normalized: string): Promise<KeywordMatch> {
    if (!normalized) return NO_MATCH;

    const properties = await this.prisma.property.findMany({
      where: OFFERABLE_PROPERTY,
      select: { id: true, code: true, keywords: { where: { isActive: true }, select: { keyword: true } } },
    });

    const byCode = properties.filter((p) => p.code && containsKeyword(normalized, p.code));
    if (byCode.length === 1) {
      return { ...NO_MATCH, propertyId: byCode[0].id, keyword: byCode[0].code, via: 'property_code' };
    }

    const byKeyword = properties
      .map((p) => ({ id: p.id, keyword: p.keywords.find((k) => containsKeyword(normalized, k.keyword))?.keyword }))
      .filter((p): p is { id: string; keyword: string } => !!p.keyword);
    if (byKeyword.length === 1) {
      return { ...NO_MATCH, propertyId: byKeyword[0].id, keyword: byKeyword[0].keyword, via: 'property_keyword' };
    }
    if (byKeyword.length > 1) {
      return { ...NO_MATCH, ambiguousPropertyIds: byKeyword.map((p) => p.id) };
    }
    return NO_MATCH;
  }
}

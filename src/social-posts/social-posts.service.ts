import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CommentStatus, PostSourceType, Prisma, SocialPlatform } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { KeywordMatcherService, normalizeForKeyword } from '../lead-capture/keyword-matcher.service';
import {
  DEFAULT_PUBLIC_REPLIES,
  DEFAULT_TIKTOK_REPLIES,
  renderDm,
  renderTiktokReply,
  validateDmTemplate,
  validateTiktokReply,
  whatsappLink,
} from '../lead-capture/comment-dm';
import {
  CreateSocialPostDto,
  ListSocialPostsQuery,
  TestMatchDto,
  UpdateSocialPostDto,
} from './dto/social-post.dto';

export interface RecentPost {
  externalPostId: string;
  permalink: string | null;
  text: string | null;
  thumbnail: string | null;
  createdAt: string | null;
}

const DEFAULT_SOURCE: Record<SocialPlatform, PostSourceType> = {
  FACEBOOK: PostSourceType.POST,
  INSTAGRAM: PostSourceType.POST,
  TIKTOK: PostSourceType.VIDEO,
  WHATSAPP: PostSourceType.WA_KEYWORD,
};

const WA_SOURCES: PostSourceType[] = [PostSourceType.WA_STATUS, PostSourceType.WA_CTWA_AD, PostSourceType.WA_KEYWORD];

const HOSTS: Record<SocialPlatform, RegExp | null> = {
  FACEBOOK: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i,
  INSTAGRAM: /(^|\.)instagram\.com$/i,
  TIKTOK: /(^|\.)tiktok\.com$/i,
  WHATSAPP: null,
};

/** "https://www.instagram.com/p/AbC123/?igsh=x" → "instagram.com/p/abc123" (para comparar permalinks). */
export const normalizePermalink = (url: string | null | undefined): string => {
  try {
    const u = new URL(String(url));
    return `${u.hostname.replace(/^(www|m|web)\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return String(url ?? '').trim().toLowerCase();
  }
};

/** Publicaciones registradas para captar leads por palabra clave (módulo "Publicaciones"). */
@Injectable()
export class SocialPostsService {
  private readonly logger = new Logger(SocialPostsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClientService,
    private readonly matcher: KeywordMatcherService,
  ) {}

  // ── Listado con métricas ─────────────────────────────────────────────────────────────

  async list(query: ListSocialPostsQuery) {
    const posts = await this.prisma.socialPost.findMany({
      where: {
        ...(query.platform ? { platform: query.platform } : {}),
        ...(query.propertyId ? { propertyId: query.propertyId } : {}),
        ...(query.active === 'true' ? { isActive: true } : query.active === 'false' ? { isActive: false } : {}),
      },
      include: { property: { select: { id: true, code: true, address: true, propertyType: true, city: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    const ids = posts.map((p) => p.id);
    if (!ids.length) return [];
    const [byStatus, leads] = await Promise.all([
      this.prisma.socialComment.groupBy({ by: ['socialPostId', 'status'], where: { socialPostId: { in: ids } }, _count: { _all: true } }),
      this.prisma.lead.groupBy({ by: ['socialPostId'], where: { socialPostId: { in: ids } }, _count: { _all: true } }),
    ]);
    return posts.map((p) => {
      const rows = byStatus.filter((r) => r.socialPostId === p.id);
      const count = (s?: CommentStatus[]) =>
        rows.filter((r) => !s || s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
      return {
        ...p,
        stats: {
          comments: count(),
          matched: count([CommentStatus.RECEIVED, CommentStatus.DM_SENT, CommentStatus.DM_FAILED, CommentStatus.REPLIED, CommentStatus.REPLY_FAILED]),
          dmSent: count([CommentStatus.DM_SENT, CommentStatus.REPLIED]),
          dmFailed: count([CommentStatus.DM_FAILED, CommentStatus.REPLY_FAILED]),
          leads: leads.find((l) => l.socialPostId === p.id)?._count._all ?? 0,
        },
      };
    });
  }

  // ── Alta / edición ───────────────────────────────────────────────────────────────────

  async create(dto: CreateSocialPostDto, userId: string | null) {
    const sourceType = dto.sourceType ?? DEFAULT_SOURCE[dto.platform];
    this.checkSource(dto.platform, sourceType);
    await this.ensureProperty(dto.propertyId);
    const dmError = validateDmTemplate(dto.dmTemplate);
    if (dmError) throw new BadRequestException(dmError);
    this.checkTiktokReplies(dto.platform, dto.publicReplyVariants);

    const resolved = await this.resolvePost(dto.platform, sourceType, dto.url, dto.externalPostId);
    const keywords = this.cleanKeywords(dto.keywords);
    if (!keywords.length && !dto.matchAnyComment) {
      throw new BadRequestException('Agrega al menos una palabra clave o activa "responder a cualquier comentario".');
    }
    try {
      return await this.prisma.socialPost.create({
        data: {
          platform: dto.platform,
          sourceType,
          waChannel: dto.platform === SocialPlatform.WHATSAPP ? dto.waChannel ?? null : null,
          externalPostId: resolved.externalPostId,
          permalink: resolved.permalink,
          propertyId: dto.propertyId,
          keywords,
          matchAnyComment: dto.matchAnyComment ?? false,
          // TikTok no permite DM a quien comenta: solo respuesta pública.
          dmTemplate: dto.platform === SocialPlatform.TIKTOK ? null : dto.dmTemplate?.trim() || null,
          publicReplyVariants: (dto.publicReplyVariants ?? []).map((v) => v.trim()).filter(Boolean),
          autoReplyEnabled: dto.autoReplyEnabled ?? true,
          startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
          endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
          isActive: dto.isActive ?? true,
          createdById: userId,
        },
      });
    } catch (error) {
      throw this.uniqueError(error);
    }
  }

  async update(id: string, dto: UpdateSocialPostDto) {
    const post = await this.prisma.socialPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Publicación no encontrada');
    if (dto.propertyId) await this.ensureProperty(dto.propertyId);
    if (dto.dmTemplate !== undefined) {
      const dmError = validateDmTemplate(dto.dmTemplate);
      if (dmError) throw new BadRequestException(dmError);
    }
    this.checkTiktokReplies(post.platform, dto.publicReplyVariants);
    let resolved: { externalPostId: string | null; permalink: string | null } | null = null;
    if (dto.url !== undefined || dto.externalPostId !== undefined) {
      resolved = await this.resolvePost(post.platform, post.sourceType, dto.url, dto.externalPostId);
    }
    const keywords = dto.keywords ? this.cleanKeywords(dto.keywords) : undefined;
    try {
      return await this.prisma.socialPost.update({
        where: { id },
        data: {
          ...(resolved ?? {}),
          ...(dto.propertyId ? { propertyId: dto.propertyId } : {}),
          ...(keywords ? { keywords } : {}),
          ...(dto.matchAnyComment !== undefined ? { matchAnyComment: dto.matchAnyComment } : {}),
          ...(dto.dmTemplate !== undefined ? { dmTemplate: dto.dmTemplate?.trim() || null } : {}),
          ...(dto.publicReplyVariants ? { publicReplyVariants: dto.publicReplyVariants.map((v) => v.trim()).filter(Boolean) } : {}),
          ...(dto.autoReplyEnabled !== undefined ? { autoReplyEnabled: dto.autoReplyEnabled } : {}),
          ...(dto.startsAt !== undefined ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null } : {}),
          ...(dto.endsAt !== undefined ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.waChannel !== undefined && post.platform === SocialPlatform.WHATSAPP ? { waChannel: dto.waChannel } : {}),
        },
      });
    } catch (error) {
      throw this.uniqueError(error);
    }
  }

  async remove(id: string) {
    const post = await this.prisma.socialPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Publicación no encontrada');
    await this.prisma.socialPost.delete({ where: { id } });
    return { ok: true };
  }

  // ── Resolución de URL → id de la publicación ──────────────────────────────────────────

  async resolvePost(
    platform: SocialPlatform,
    sourceType: PostSourceType,
    url?: string,
    externalPostId?: string,
  ): Promise<{ externalPostId: string | null; permalink: string | null }> {
    if (platform === SocialPlatform.WHATSAPP) {
      if (sourceType === PostSourceType.WA_KEYWORD) return { externalPostId: null, permalink: null };
      if (!externalPostId?.trim()) {
        throw new BadRequestException('Indica el id del estado o del anuncio de WhatsApp.');
      }
      return { externalPostId: externalPostId.trim(), permalink: null };
    }
    if (externalPostId?.trim()) {
      return { externalPostId: externalPostId.trim(), permalink: url?.trim() || null };
    }
    if (!url?.trim()) throw new BadRequestException('Pega la URL de la publicación.');

    let parsed: URL;
    try {
      parsed = new URL(url.trim());
    } catch {
      throw new BadRequestException('La URL no es válida.');
    }
    if (!HOSTS[platform]?.test(parsed.hostname)) {
      throw new BadRequestException(`La URL no es de ${platform === 'FACEBOOK' ? 'Facebook' : platform === 'INSTAGRAM' ? 'Instagram' : 'TikTok'}.`);
    }

    if (platform === SocialPlatform.TIKTOK) {
      const id = /\/video\/(\d{6,})/.exec(parsed.pathname)?.[1];
      if (!id) {
        throw new BadRequestException('Usa el enlace completo del video (tiktok.com/@cuenta/video/<número>).');
      }
      return { externalPostId: id, permalink: `https://www.tiktok.com${parsed.pathname}` };
    }

    // Facebook / Instagram: se busca en los posts de la página conectada (n8n BRE-15).
    const result = await this.n8n.call<{ found?: boolean; post?: RecentPost; error?: string }>(
      'bre-15-listar-publicaciones',
      { action: 'resolve', platform, url: url.trim() },
      30_000,
    );
    if (!result.ok) {
      throw new BadRequestException(
        `No se pudo consultar ${platform === 'FACEBOOK' ? 'Facebook' : 'Instagram'} (${result.error ?? 'n8n no disponible'}). Puedes escribir el id de la publicación en el campo avanzado.`,
      );
    }
    if (!result.data?.found || !result.data.post?.externalPostId) {
      throw new BadRequestException('No encontramos esta publicación en la página conectada. Revisa que sea de la página de la empresa y que no tenga más de 100 publicaciones de antigüedad.');
    }
    return { externalPostId: result.data.post.externalPostId, permalink: result.data.post.permalink ?? url.trim() };
  }

  async recent(platform: SocialPlatform): Promise<RecentPost[]> {
    if (platform === SocialPlatform.WHATSAPP) {
      throw new BadRequestException('El listado de publicaciones recientes está disponible para Facebook, Instagram y TikTok.');
    }
    const result = await this.n8n.call<{ posts?: RecentPost[] }>('bre-15-listar-publicaciones', { action: 'list', platform }, 30_000);
    if (!result.ok) throw new BadRequestException(`No se pudo consultar la página (${result.error ?? 'n8n no disponible'}).`);
    const registered = await this.prisma.socialPost.findMany({
      where: { platform, externalPostId: { in: (result.data?.posts ?? []).map((p) => p.externalPostId) } },
      select: { externalPostId: true, property: { select: { code: true } } },
    });
    return (result.data?.posts ?? []).map((p) => ({
      ...p,
      registeredFor: registered.find((r) => r.externalPostId === p.externalPostId)?.property?.code ?? null,
    }));
  }

  // ── Probar un comentario ──────────────────────────────────────────────────────────────

  async testMatch(dto: TestMatchDto) {
    const match =
      dto.platform === SocialPlatform.WHATSAPP
        ? await this.matcher.matchWhatsApp({ lineCode: 'EMPRESA', text: dto.text })
        : await this.matcher.matchComment(dto.platform, dto.externalPostId ?? null, dto.text);
    let preview: string | null = null;
    if (match.propertyId) {
      const [property, post, settings] = await Promise.all([
        this.prisma.property.findUnique({
          where: { id: match.propertyId },
          select: { code: true, propertyType: true, referenceSector: true, landArea: true, constructionArea: true, price: true, hasBasicServices: true, basicServices: true, city: { select: { name: true } } },
        }),
        match.socialPostId ? this.prisma.socialPost.findUnique({ where: { id: match.socialPostId } }) : null,
        this.prisma.leadCaptureSettings.findFirst(),
      ]);
      if (property && dto.platform === SocialPlatform.TIKTOK) {
        const variants = post?.publicReplyVariants?.length ? post.publicReplyVariants : settings?.tiktokReplyVariants?.length ? settings.tiktokReplyVariants : DEFAULT_TIKTOK_REPLIES;
        preview = renderTiktokReply(variants[0], { username: dto.authorName ?? 'ana.re', refCode: 'TK-XXXXX' });
      } else if (property) {
        preview = renderDm(post?.dmTemplate ?? settings?.defaultDmTemplate, {
          authorName: dto.authorName ?? 'Juan',
          property: {
            code: property.code,
            propertyType: property.propertyType,
            cityName: property.city?.name ?? null,
            referenceSector: property.referenceSector,
            landArea: Number(property.landArea) || null,
            constructionArea: Number(property.constructionArea) || null,
            price: Number(property.price) || 0,
            basicServices: property.hasBasicServices && Array.isArray(property.basicServices) ? (property.basicServices as string[]).map(String) : [],
          },
          link: whatsappLink(settings?.companyWaNumber, property.code, 'FB-XXXXX'),
        });
      }
    }
    const properties = match.ambiguousPropertyIds.length
      ? await this.prisma.property.findMany({ where: { id: { in: match.ambiguousPropertyIds } }, select: { code: true } })
      : [];
    return {
      ...match,
      propertyCode: match.propertyId
        ? (await this.prisma.property.findUnique({ where: { id: match.propertyId }, select: { code: true } }))?.code ?? null
        : null,
      ambiguousCodes: properties.map((p) => p.code),
      dmPreview: preview,
      publicReplyExample: DEFAULT_PUBLIC_REPLIES[0],
    };
  }

  // ── Palabras clave globales de una propiedad ──────────────────────────────────────────

  async getPropertyKeywords(propertyId: string) {
    await this.ensureProperty(propertyId);
    const rows = await this.prisma.propertyKeyword.findMany({
      where: { propertyId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => r.keyword);
  }

  async setPropertyKeywords(propertyId: string, keywords: string[]) {
    await this.ensureProperty(propertyId);
    const clean = this.cleanKeywords(keywords);
    await this.prisma.$transaction([
      this.prisma.propertyKeyword.deleteMany({ where: { propertyId, keyword: { notIn: clean } } }),
      ...clean.map((keyword) =>
        this.prisma.propertyKeyword.upsert({
          where: { propertyId_keyword: { propertyId, keyword } },
          create: { propertyId, keyword },
          update: { isActive: true },
        }),
      ),
    ]);
    return clean;
  }

  // ── Migración de las URLs existentes de las propiedades ───────────────────────────────

  /** Convierte facebookUrl / instagramUrl / tiktokUrl de las propiedades en publicaciones. Idempotente. */
  async migratePropertyUrls(userId: string | null) {
    const properties = await this.prisma.property.findMany({
      where: { deletedAt: null, OR: [{ facebookUrl: { not: null } }, { instagramUrl: { not: null } }, { tiktokUrl: { not: null } }] },
      select: { id: true, code: true, facebookUrl: true, instagramUrl: true, tiktokUrl: true },
    });
    const existing = await this.prisma.socialPost.findMany({ select: { permalink: true } });
    const known = new Set(existing.map((p) => normalizePermalink(p.permalink)));
    const report = { created: 0, skipped: 0, failed: [] as { code: string; platform: string; reason: string }[] };

    for (const p of properties) {
      const items: [SocialPlatform, string | null][] = [
        [SocialPlatform.FACEBOOK, p.facebookUrl],
        [SocialPlatform.INSTAGRAM, p.instagramUrl],
        [SocialPlatform.TIKTOK, p.tiktokUrl],
      ];
      for (const [platform, url] of items) {
        if (!url?.trim()) continue;
        if (known.has(normalizePermalink(url))) {
          report.skipped += 1;
          continue;
        }
        try {
          const resolved = await this.resolvePost(platform, DEFAULT_SOURCE[platform], url);
          await this.prisma.socialPost.create({
            data: {
              platform,
              sourceType: DEFAULT_SOURCE[platform],
              externalPostId: resolved.externalPostId,
              permalink: resolved.permalink,
              propertyId: p.id,
              keywords: [],
              // Sin palabra clave todavía: queda inactiva hasta que el asesor la configure.
              isActive: false,
              createdById: userId,
            },
          });
          known.add(normalizePermalink(resolved.permalink ?? url));
          report.created += 1;
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          report.failed.push({ code: p.code, platform, reason: reason.slice(0, 200) });
        }
      }
    }
    return report;
  }

  // ── utilidades ────────────────────────────────────────────────────────────────────────

  cleanKeywords(keywords: string[]): string[] {
    // Cada elemento puede traer varias palabras separadas por coma: "casa, lote" → ["casa", "lote"].
    const parts = keywords.flatMap((k) => k.split(/[,;\n]/));
    return [...new Set(parts.map((k) => normalizeForKeyword(k)).filter((k) => k.length >= 2))].slice(0, 20);
  }

  /** TikTok: cada respuesta pública sin enlaces y con {ref_code}. */
  private checkTiktokReplies(platform: SocialPlatform, variants?: string[]) {
    if (platform !== SocialPlatform.TIKTOK || !variants?.length) return;
    for (const v of variants.map((x) => x.trim()).filter(Boolean)) {
      const error = validateTiktokReply(v);
      if (error) throw new BadRequestException(`${error} ("${v.slice(0, 60)}")`);
    }
  }

  private checkSource(platform: SocialPlatform, sourceType: PostSourceType) {
    const ok =
      platform === SocialPlatform.WHATSAPP ? WA_SOURCES.includes(sourceType) : sourceType === DEFAULT_SOURCE[platform];
    if (!ok) throw new BadRequestException('El tipo de publicación no corresponde a la plataforma.');
  }

  private async ensureProperty(id: string) {
    const exists = await this.prisma.property.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!exists) throw new NotFoundException('Propiedad no encontrada');
  }

  private uniqueError(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return new ConflictException('Esta publicación ya está registrada (en esta u otra propiedad).');
    }
    return error;
  }
}

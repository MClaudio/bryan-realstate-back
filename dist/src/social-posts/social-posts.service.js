"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var SocialPostsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SocialPostsService = exports.normalizePermalink = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const keyword_matcher_service_1 = require("../lead-capture/keyword-matcher.service");
const comment_dm_1 = require("../lead-capture/comment-dm");
const DEFAULT_SOURCE = {
    FACEBOOK: client_1.PostSourceType.POST,
    INSTAGRAM: client_1.PostSourceType.POST,
    TIKTOK: client_1.PostSourceType.VIDEO,
    WHATSAPP: client_1.PostSourceType.WA_KEYWORD,
};
const WA_SOURCES = [client_1.PostSourceType.WA_STATUS, client_1.PostSourceType.WA_CTWA_AD, client_1.PostSourceType.WA_KEYWORD];
const HOSTS = {
    FACEBOOK: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i,
    INSTAGRAM: /(^|\.)instagram\.com$/i,
    TIKTOK: /(^|\.)tiktok\.com$/i,
    WHATSAPP: null,
};
const normalizePermalink = (url) => {
    try {
        const u = new URL(String(url));
        return `${u.hostname.replace(/^(www|m|web)\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
    }
    catch {
        return String(url ?? '').trim().toLowerCase();
    }
};
exports.normalizePermalink = normalizePermalink;
let SocialPostsService = SocialPostsService_1 = class SocialPostsService {
    prisma;
    n8n;
    matcher;
    logger = new common_1.Logger(SocialPostsService_1.name);
    constructor(prisma, n8n, matcher) {
        this.prisma = prisma;
        this.n8n = n8n;
        this.matcher = matcher;
    }
    async list(query) {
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
        if (!ids.length)
            return [];
        const [byStatus, leads] = await Promise.all([
            this.prisma.socialComment.groupBy({ by: ['socialPostId', 'status'], where: { socialPostId: { in: ids } }, _count: { _all: true } }),
            this.prisma.lead.groupBy({ by: ['socialPostId'], where: { socialPostId: { in: ids } }, _count: { _all: true } }),
        ]);
        return posts.map((p) => {
            const rows = byStatus.filter((r) => r.socialPostId === p.id);
            const count = (s) => rows.filter((r) => !s || s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
            return {
                ...p,
                stats: {
                    comments: count(),
                    matched: count([client_1.CommentStatus.RECEIVED, client_1.CommentStatus.DM_SENT, client_1.CommentStatus.DM_FAILED, client_1.CommentStatus.REPLIED, client_1.CommentStatus.REPLY_FAILED]),
                    dmSent: count([client_1.CommentStatus.DM_SENT, client_1.CommentStatus.REPLIED]),
                    dmFailed: count([client_1.CommentStatus.DM_FAILED, client_1.CommentStatus.REPLY_FAILED]),
                    leads: leads.find((l) => l.socialPostId === p.id)?._count._all ?? 0,
                },
            };
        });
    }
    async create(dto, userId) {
        const sourceType = dto.sourceType ?? DEFAULT_SOURCE[dto.platform];
        this.checkSource(dto.platform, sourceType);
        await this.ensureProperty(dto.propertyId);
        const dmError = (0, comment_dm_1.validateDmTemplate)(dto.dmTemplate);
        if (dmError)
            throw new common_1.BadRequestException(dmError);
        this.checkTiktokReplies(dto.platform, dto.publicReplyVariants);
        const resolved = await this.resolvePost(dto.platform, sourceType, dto.url, dto.externalPostId);
        const keywords = this.cleanKeywords(dto.keywords);
        if (!keywords.length && !dto.matchAnyComment) {
            throw new common_1.BadRequestException('Agrega al menos una palabra clave o activa "responder a cualquier comentario".');
        }
        try {
            return await this.prisma.socialPost.create({
                data: {
                    platform: dto.platform,
                    sourceType,
                    waChannel: dto.platform === client_1.SocialPlatform.WHATSAPP ? dto.waChannel ?? null : null,
                    externalPostId: resolved.externalPostId,
                    permalink: resolved.permalink,
                    propertyId: dto.propertyId,
                    keywords,
                    matchAnyComment: dto.matchAnyComment ?? false,
                    dmTemplate: dto.platform === client_1.SocialPlatform.TIKTOK ? null : dto.dmTemplate?.trim() || null,
                    publicReplyVariants: (dto.publicReplyVariants ?? []).map((v) => v.trim()).filter(Boolean),
                    autoReplyEnabled: dto.autoReplyEnabled ?? true,
                    startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
                    endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
                    isActive: dto.isActive ?? true,
                    createdById: userId,
                },
            });
        }
        catch (error) {
            throw this.uniqueError(error);
        }
    }
    async update(id, dto) {
        const post = await this.prisma.socialPost.findUnique({ where: { id } });
        if (!post)
            throw new common_1.NotFoundException('Publicación no encontrada');
        if (dto.propertyId)
            await this.ensureProperty(dto.propertyId);
        if (dto.dmTemplate !== undefined) {
            const dmError = (0, comment_dm_1.validateDmTemplate)(dto.dmTemplate);
            if (dmError)
                throw new common_1.BadRequestException(dmError);
        }
        this.checkTiktokReplies(post.platform, dto.publicReplyVariants);
        let resolved = null;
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
                    ...(dto.waChannel !== undefined && post.platform === client_1.SocialPlatform.WHATSAPP ? { waChannel: dto.waChannel } : {}),
                },
            });
        }
        catch (error) {
            throw this.uniqueError(error);
        }
    }
    async remove(id) {
        const post = await this.prisma.socialPost.findUnique({ where: { id } });
        if (!post)
            throw new common_1.NotFoundException('Publicación no encontrada');
        await this.prisma.socialPost.delete({ where: { id } });
        return { ok: true };
    }
    async resolvePost(platform, sourceType, url, externalPostId) {
        if (platform === client_1.SocialPlatform.WHATSAPP) {
            if (sourceType === client_1.PostSourceType.WA_KEYWORD)
                return { externalPostId: null, permalink: null };
            if (!externalPostId?.trim()) {
                throw new common_1.BadRequestException('Indica el id del estado o del anuncio de WhatsApp.');
            }
            return { externalPostId: externalPostId.trim(), permalink: null };
        }
        if (externalPostId?.trim()) {
            return { externalPostId: externalPostId.trim(), permalink: url?.trim() || null };
        }
        if (!url?.trim())
            throw new common_1.BadRequestException('Pega la URL de la publicación.');
        let parsed;
        try {
            parsed = new URL(url.trim());
        }
        catch {
            throw new common_1.BadRequestException('La URL no es válida.');
        }
        if (!HOSTS[platform]?.test(parsed.hostname)) {
            throw new common_1.BadRequestException(`La URL no es de ${platform === 'FACEBOOK' ? 'Facebook' : platform === 'INSTAGRAM' ? 'Instagram' : 'TikTok'}.`);
        }
        if (platform === client_1.SocialPlatform.TIKTOK) {
            const id = /\/video\/(\d{6,})/.exec(parsed.pathname)?.[1];
            if (!id) {
                throw new common_1.BadRequestException('Usa el enlace completo del video (tiktok.com/@cuenta/video/<número>).');
            }
            return { externalPostId: id, permalink: `https://www.tiktok.com${parsed.pathname}` };
        }
        const result = await this.n8n.call('bre-15-listar-publicaciones', { action: 'resolve', platform, url: url.trim() }, 30_000);
        if (!result.ok) {
            throw new common_1.BadRequestException(`No se pudo consultar ${platform === 'FACEBOOK' ? 'Facebook' : 'Instagram'} (${result.error ?? 'n8n no disponible'}). Puedes escribir el id de la publicación en el campo avanzado.`);
        }
        if (!result.data?.found || !result.data.post?.externalPostId) {
            throw new common_1.BadRequestException('No encontramos esta publicación en la página conectada. Revisa que sea de la página de la empresa y que no tenga más de 100 publicaciones de antigüedad.');
        }
        return { externalPostId: result.data.post.externalPostId, permalink: result.data.post.permalink ?? url.trim() };
    }
    async recent(platform) {
        if (platform === client_1.SocialPlatform.WHATSAPP) {
            throw new common_1.BadRequestException('El listado de publicaciones recientes está disponible para Facebook, Instagram y TikTok.');
        }
        const result = await this.n8n.call('bre-15-listar-publicaciones', { action: 'list', platform }, 30_000);
        if (!result.ok)
            throw new common_1.BadRequestException(`No se pudo consultar la página (${result.error ?? 'n8n no disponible'}).`);
        const registered = await this.prisma.socialPost.findMany({
            where: { platform, externalPostId: { in: (result.data?.posts ?? []).map((p) => p.externalPostId) } },
            select: { externalPostId: true, property: { select: { code: true } } },
        });
        return (result.data?.posts ?? []).map((p) => ({
            ...p,
            registeredFor: registered.find((r) => r.externalPostId === p.externalPostId)?.property?.code ?? null,
        }));
    }
    async testMatch(dto) {
        const match = dto.platform === client_1.SocialPlatform.WHATSAPP
            ? await this.matcher.matchWhatsApp({ lineCode: 'EMPRESA', text: dto.text })
            : await this.matcher.matchComment(dto.platform, dto.externalPostId ?? null, dto.text);
        let preview = null;
        if (match.propertyId) {
            const [property, post, settings] = await Promise.all([
                this.prisma.property.findUnique({
                    where: { id: match.propertyId },
                    select: { code: true, propertyType: true, referenceSector: true, landArea: true, constructionArea: true, price: true, hasBasicServices: true, basicServices: true, city: { select: { name: true } } },
                }),
                match.socialPostId ? this.prisma.socialPost.findUnique({ where: { id: match.socialPostId } }) : null,
                this.prisma.leadCaptureSettings.findFirst(),
            ]);
            if (property && dto.platform === client_1.SocialPlatform.TIKTOK) {
                const variants = post?.publicReplyVariants?.length ? post.publicReplyVariants : settings?.tiktokReplyVariants?.length ? settings.tiktokReplyVariants : comment_dm_1.DEFAULT_TIKTOK_REPLIES;
                preview = (0, comment_dm_1.renderTiktokReply)(variants[0], { username: dto.authorName ?? 'ana.re', refCode: 'TK-XXXXX' });
            }
            else if (property) {
                preview = (0, comment_dm_1.renderDm)(post?.dmTemplate ?? settings?.defaultDmTemplate, {
                    authorName: dto.authorName ?? 'Juan',
                    property: {
                        code: property.code,
                        propertyType: property.propertyType,
                        cityName: property.city?.name ?? null,
                        referenceSector: property.referenceSector,
                        landArea: Number(property.landArea) || null,
                        constructionArea: Number(property.constructionArea) || null,
                        price: Number(property.price) || 0,
                        basicServices: property.hasBasicServices && Array.isArray(property.basicServices) ? property.basicServices.map(String) : [],
                    },
                    link: (0, comment_dm_1.whatsappLink)(settings?.companyWaNumber, property.code, 'FB-XXXXX'),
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
            publicReplyExample: comment_dm_1.DEFAULT_PUBLIC_REPLIES[0],
        };
    }
    async getPropertyKeywords(propertyId) {
        await this.ensureProperty(propertyId);
        const rows = await this.prisma.propertyKeyword.findMany({
            where: { propertyId, isActive: true },
            orderBy: { createdAt: 'asc' },
        });
        return rows.map((r) => r.keyword);
    }
    async setPropertyKeywords(propertyId, keywords) {
        await this.ensureProperty(propertyId);
        const clean = this.cleanKeywords(keywords);
        await this.prisma.$transaction([
            this.prisma.propertyKeyword.deleteMany({ where: { propertyId, keyword: { notIn: clean } } }),
            ...clean.map((keyword) => this.prisma.propertyKeyword.upsert({
                where: { propertyId_keyword: { propertyId, keyword } },
                create: { propertyId, keyword },
                update: { isActive: true },
            })),
        ]);
        return clean;
    }
    async migratePropertyUrls(userId) {
        const properties = await this.prisma.property.findMany({
            where: { deletedAt: null, OR: [{ facebookUrl: { not: null } }, { instagramUrl: { not: null } }, { tiktokUrl: { not: null } }] },
            select: { id: true, code: true, facebookUrl: true, instagramUrl: true, tiktokUrl: true },
        });
        const existing = await this.prisma.socialPost.findMany({ select: { permalink: true } });
        const known = new Set(existing.map((p) => (0, exports.normalizePermalink)(p.permalink)));
        const report = { created: 0, skipped: 0, failed: [] };
        for (const p of properties) {
            const items = [
                [client_1.SocialPlatform.FACEBOOK, p.facebookUrl],
                [client_1.SocialPlatform.INSTAGRAM, p.instagramUrl],
                [client_1.SocialPlatform.TIKTOK, p.tiktokUrl],
            ];
            for (const [platform, url] of items) {
                if (!url?.trim())
                    continue;
                if (known.has((0, exports.normalizePermalink)(url))) {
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
                            isActive: false,
                            createdById: userId,
                        },
                    });
                    known.add((0, exports.normalizePermalink)(resolved.permalink ?? url));
                    report.created += 1;
                }
                catch (error) {
                    const reason = error instanceof Error ? error.message : String(error);
                    report.failed.push({ code: p.code, platform, reason: reason.slice(0, 200) });
                }
            }
        }
        return report;
    }
    cleanKeywords(keywords) {
        const parts = keywords.flatMap((k) => k.split(/[,;\n]/));
        return [...new Set(parts.map((k) => (0, keyword_matcher_service_1.normalizeForKeyword)(k)).filter((k) => k.length >= 2))].slice(0, 20);
    }
    checkTiktokReplies(platform, variants) {
        if (platform !== client_1.SocialPlatform.TIKTOK || !variants?.length)
            return;
        for (const v of variants.map((x) => x.trim()).filter(Boolean)) {
            const error = (0, comment_dm_1.validateTiktokReply)(v);
            if (error)
                throw new common_1.BadRequestException(`${error} ("${v.slice(0, 60)}")`);
        }
    }
    checkSource(platform, sourceType) {
        const ok = platform === client_1.SocialPlatform.WHATSAPP ? WA_SOURCES.includes(sourceType) : sourceType === DEFAULT_SOURCE[platform];
        if (!ok)
            throw new common_1.BadRequestException('El tipo de publicación no corresponde a la plataforma.');
    }
    async ensureProperty(id) {
        const exists = await this.prisma.property.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
        if (!exists)
            throw new common_1.NotFoundException('Propiedad no encontrada');
    }
    uniqueError(error) {
        if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return new common_1.ConflictException('Esta publicación ya está registrada (en esta u otra propiedad).');
        }
        return error;
    }
};
exports.SocialPostsService = SocialPostsService;
exports.SocialPostsService = SocialPostsService = SocialPostsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        keyword_matcher_service_1.KeywordMatcherService])
], SocialPostsService);
//# sourceMappingURL=social-posts.service.js.map
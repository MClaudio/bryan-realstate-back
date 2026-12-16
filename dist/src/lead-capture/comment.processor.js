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
var CommentProcessor_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommentProcessor = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const inbound_queue_service_1 = require("../internal/inbound-queue.service");
const capture_core_service_1 = require("./capture-core.service");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const comment_dm_1 = require("./comment-dm");
const PROPERTY_FOR_DM = {
    id: true,
    code: true,
    propertyType: true,
    referenceSector: true,
    landArea: true,
    constructionArea: true,
    price: true,
    hasBasicServices: true,
    basicServices: true,
    advisorId: true,
    city: { select: { name: true } },
};
const toDmProperty = (p) => ({
    code: p.code,
    propertyType: p.propertyType,
    cityName: p.city?.name ?? null,
    referenceSector: p.referenceSector,
    landArea: Number(p.landArea) || null,
    constructionArea: Number(p.constructionArea) || null,
    price: Number(p.price) || 0,
    basicServices: p.hasBasicServices && Array.isArray(p.basicServices)
        ? p.basicServices.map(String)
        : [],
});
let CommentProcessor = CommentProcessor_1 = class CommentProcessor {
    prisma;
    queue;
    core;
    matcher;
    n8n;
    logger = new common_1.Logger(CommentProcessor_1.name);
    constructor(prisma, queue, core, matcher, n8n) {
        this.prisma = prisma;
        this.queue = queue;
        this.core = core;
        this.matcher = matcher;
        this.n8n = n8n;
    }
    onModuleInit() {
        this.queue.register(client_1.IntegrationSource.META, (event) => this.handle(event));
        this.queue.register(client_1.IntegrationSource.TIKTOK, (event) => this.handle(event));
    }
    async isOwnAccount(platform, accountId) {
        const id = String(accountId ?? '').trim();
        if (!id || id === '0')
            return true;
        const row = await this.prisma.integrationCredential.findUnique({
            where: { provider: 'META' },
            select: { config: true },
        });
        const config = (row?.config ?? {});
        if (!config.pageId)
            return true;
        const own = platform === client_1.SocialPlatform.INSTAGRAM ? config.igUserId : config.pageId;
        return !!own && String(own) === id;
    }
    async handle(event) {
        const data = event.payload;
        if (!data?.commentId || !data.text || (data.verb && data.verb !== 'add'))
            return 'IGNORED';
        const platform = data.platform === 'INSTAGRAM'
            ? client_1.SocialPlatform.INSTAGRAM
            : data.platform === 'TIKTOK'
                ? client_1.SocialPlatform.TIKTOK
                : client_1.SocialPlatform.FACEBOOK;
        const isTiktok = platform === client_1.SocialPlatform.TIKTOK;
        if (!isTiktok && !(await this.isOwnAccount(platform, data.accountId))) {
            this.logger.debug(`Comentario de otra cuenta (${data.accountId}) ignorado`);
            return 'IGNORED';
        }
        const commentedAt = this.toDate(data.createdTime);
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        const windowDays = settings?.commentWindowDays ?? 7;
        let comment;
        try {
            comment = await this.prisma.socialComment.create({
                data: {
                    platform,
                    externalCommentId: data.commentId,
                    externalPostId: data.postId,
                    authorExternalId: data.authorId,
                    authorName: data.authorName ?? null,
                    text: data.text.slice(0, 2000),
                    commentedAt,
                    status: client_1.CommentStatus.RECEIVED,
                },
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002')
                return 'IGNORED';
            throw error;
        }
        if (Date.now() - commentedAt.getTime() > windowDays * 86_400_000) {
            await this.setStatus(comment.id, client_1.CommentStatus.EXPIRED);
            return 'IGNORED';
        }
        const match = await this.matcher.matchComment(platform, data.postId, data.text);
        if (!match.propertyId && !match.ambiguousPropertyIds.length) {
            await this.setStatus(comment.id, client_1.CommentStatus.NO_MATCH);
            return;
        }
        const channel = isTiktok
            ? client_1.LeadChannel.TIKTOK_COMMENT
            : platform === client_1.SocialPlatform.INSTAGRAM
                ? client_1.LeadChannel.INSTAGRAM_COMMENT
                : client_1.LeadChannel.FACEBOOK_COMMENT;
        if (!data.authorId) {
            await this.setStatus(comment.id, client_1.CommentStatus.IGNORED, 'Comentario sin autor identificable');
            return;
        }
        const identity = await this.core.upsertIdentity({
            kind: isTiktok
                ? client_1.IdentityKind.TIKTOK_USER
                : platform === client_1.SocialPlatform.INSTAGRAM
                    ? client_1.IdentityKind.INSTAGRAM_IGSID
                    : client_1.IdentityKind.FACEBOOK_USER,
            externalId: data.authorId,
            displayName: data.authorName ?? null,
            username: platform === client_1.SocialPlatform.FACEBOOK ? null : (data.authorName ?? null),
        });
        const property = match.propertyId
            ? await this.prisma.property.findUnique({
                where: { id: match.propertyId },
                select: PROPERTY_FOR_DM,
            })
            : null;
        const { lead, created } = await this.core.ensureLead({
            identity,
            source: channel,
            stage: client_1.LeadStage.NUEVO,
            assignedUserId: property?.advisorId ?? null,
            propertyId: property?.id ?? null,
            socialPostId: match.socialPostId,
            firstContactAt: commentedAt,
        });
        if (!created && property && !lead.propertyId) {
            await this.prisma.lead.update({
                where: { id: lead.id },
                data: {
                    propertyId: property.id,
                    socialPostId: lead.socialPostId ?? match.socialPostId,
                },
            });
        }
        await this.prisma.socialComment.update({
            where: { id: comment.id },
            data: {
                leadId: lead.id,
                propertyId: property?.id ?? null,
                socialPostId: match.socialPostId,
                matchedKeyword: match.keyword,
            },
        });
        await this.core.addEvent(lead.id, 'comentario', {
            plataforma: platform,
            comentario: data.text.slice(0, 300),
            via: match.via,
            keyword: match.keyword,
            ambiguo: match.ambiguousPropertyIds,
        }, 'sistema');
        const post = match.socialPostId
            ? await this.prisma.socialPost.findUnique({
                where: { id: match.socialPostId },
            })
            : null;
        if (isTiktok) {
            const template = (0, comment_dm_1.pickVariant)(post?.publicReplyVariants ?? settings?.tiktokReplyVariants, comment_dm_1.DEFAULT_TIKTOK_REPLIES);
            const replyText = (0, comment_dm_1.renderTiktokReply)(template, {
                username: data.authorName ?? null,
                refCode: lead.refCode,
            });
            if (post && !post.autoReplyEnabled) {
                await this.setStatus(comment.id, client_1.CommentStatus.RECEIVED, 'Respuesta automática desactivada en la publicación');
            }
            else {
                await this.replyTiktok(comment.id, lead.id, data.postId, data.commentId, replyText);
            }
            if (match.ambiguousPropertyIds.length && !property) {
                await this.core.notifyOwnerOrAdmins(null, 'Comentario en un video sin registrar', `"${data.text.slice(0, 80)}" en TikTok coincide con varias propiedades. Registra el video en su propiedad.`, lead);
            }
            if (created) {
                await this.core.notifyOwnerOrAdmins(lead.assignedUserId, 'Nuevo lead por comentario – TikTok', `${data.authorName ? '@' + data.authorName : 'Alguien'} comentó "${data.text.slice(0, 80)}"${property ? ` en ${property.code}` : ''}. Escribirá por WhatsApp con ${lead.refCode}.`, lead, { push: true });
            }
            return;
        }
        let dmText;
        if (property) {
            dmText = (0, comment_dm_1.renderDm)(post?.dmTemplate ?? settings?.defaultDmTemplate, {
                authorName: data.authorName ?? null,
                property: toDmProperty(property),
                link: (0, comment_dm_1.whatsappLink)(settings?.companyWaNumber, property.code, lead.refCode),
            });
        }
        else {
            const options = await this.prisma.property.findMany({
                where: { id: { in: match.ambiguousPropertyIds } },
                select: PROPERTY_FOR_DM,
            });
            dmText = (0, comment_dm_1.renderAmbiguousDm)(data.authorName ?? null, options.map(toDmProperty), (0, comment_dm_1.whatsappLink)(settings?.companyWaNumber, null, lead.refCode));
            await this.core.notifyOwnerOrAdmins(null, 'Comentario en una publicación sin registrar', `"${data.text.slice(0, 80)}" en ${platform === client_1.SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'} coincide con ${options.map((o) => o.code).join(', ')}. Registra la publicación en su propiedad para responder con precisión.`, lead);
        }
        const publicReply = (0, comment_dm_1.pickVariant)(post?.publicReplyVariants ?? settings?.publicReplyVariants, comment_dm_1.DEFAULT_PUBLIC_REPLIES);
        if (post && !post.autoReplyEnabled) {
            await this.setStatus(comment.id, client_1.CommentStatus.RECEIVED, 'Respuesta automática desactivada en la publicación');
        }
        else {
            await this.reply(comment.id, lead.id, platform, data.commentId, dmText, publicReply);
        }
        if (created) {
            await this.core.notifyOwnerOrAdmins(lead.assignedUserId, `Nuevo lead por comentario – ${platform === client_1.SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'}`, `${data.authorName ?? 'Alguien'} comentó "${data.text.slice(0, 80)}"${property ? ` en ${property.code}` : ''}.`, lead, { push: true });
        }
    }
    async reply(commentId, leadId, platform, externalCommentId, dmText, publicReply) {
        const result = await this.n8n.call('bre-11-responder-comentario-meta', {
            socialCommentId: commentId,
            platform,
            commentId: externalCommentId,
            dmText,
            publicReply,
        }, 30_000);
        const dm = result.data?.dm;
        const pub = result.data?.publicReply;
        const ok = result.ok && dm?.ok === true;
        await this.prisma.socialComment.update({
            where: { id: commentId },
            data: {
                status: ok ? client_1.CommentStatus.DM_SENT : client_1.CommentStatus.DM_FAILED,
                repliedAt: ok ? new Date() : null,
                replyExternalId: pub?.id ?? null,
                error: ok
                    ? pub && !pub.ok
                        ? `Respuesta pública: ${pub.error ?? 'falló'}`
                        : null
                    : String(dm?.error ?? result.error ?? 'Sin respuesta de n8n').slice(0, 500),
            },
        });
        await this.core.addEvent(leadId, ok ? 'dm_enviado' : 'dm_fallido', { error: ok ? null : (dm?.error ?? result.error) }, 'sistema');
    }
    async replyTiktok(commentId, leadId, videoId, externalCommentId, text) {
        const result = await this.n8n.call('bre-13-responder-comentario-tiktok', {
            socialCommentId: commentId,
            videoId,
            commentId: externalCommentId,
            text,
        }, 30_000);
        const ok = result.ok && result.data?.reply?.ok === true;
        await this.prisma.socialComment.update({
            where: { id: commentId },
            data: {
                status: ok ? client_1.CommentStatus.REPLIED : client_1.CommentStatus.REPLY_FAILED,
                repliedAt: ok ? new Date() : null,
                replyExternalId: result.data?.reply?.id ?? null,
                error: ok
                    ? null
                    : String(result.data?.reply?.error ??
                        result.error ??
                        'Sin respuesta de n8n').slice(0, 500),
            },
        });
        await this.core.addEvent(leadId, ok ? 'respuesta_tiktok' : 'respuesta_tiktok_fallida', { texto: text }, 'sistema');
    }
    setStatus(id, status, error) {
        return this.prisma.socialComment.update({
            where: { id },
            data: { status, error: error ?? null },
        });
    }
    toDate(value) {
        if (typeof value === 'number')
            return new Date(value < 1e12 ? value * 1000 : value);
        const d = value ? new Date(value) : new Date();
        return Number.isNaN(d.getTime()) ? new Date() : d;
    }
};
exports.CommentProcessor = CommentProcessor;
exports.CommentProcessor = CommentProcessor = CommentProcessor_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inbound_queue_service_1.InboundQueueService,
        capture_core_service_1.CaptureCoreService,
        keyword_matcher_service_1.KeywordMatcherService,
        n8n_client_service_1.N8nClientService])
], CommentProcessor);
//# sourceMappingURL=comment.processor.js.map
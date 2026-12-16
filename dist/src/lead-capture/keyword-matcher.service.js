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
Object.defineProperty(exports, "__esModule", { value: true });
exports.KeywordMatcherService = exports.containsKeyword = exports.normalizeForKeyword = exports.OFFERABLE_PROPERTY = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const text_utils_1 = require("../recommendations/text-utils");
const NO_MATCH = {
    propertyId: null,
    socialPostId: null,
    keyword: null,
    via: null,
    ambiguousPropertyIds: [],
};
exports.OFFERABLE_PROPERTY = {
    isPublic: true,
    isActive: true,
    deletedAt: null,
    botEnabled: true,
    status: client_1.PropertyStatus.Nuevo,
};
const normalizeForKeyword = (value) => (0, text_utils_1.normalizeText)(value ?? '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
exports.normalizeForKeyword = normalizeForKeyword;
const containsKeyword = (normalizedText, keyword) => {
    const kw = (0, exports.normalizeForKeyword)(keyword);
    if (!kw)
        return false;
    return ` ${normalizedText} `.includes(` ${kw} `);
};
exports.containsKeyword = containsKeyword;
const isLive = (post, now) => post.isActive &&
    (!post.startsAt || post.startsAt <= now) &&
    (!post.endsAt || post.endsAt >= now);
let KeywordMatcherService = class KeywordMatcherService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async matchComment(platform, externalPostId, text) {
        const normalized = (0, exports.normalizeForKeyword)(text);
        const now = new Date();
        if (externalPostId) {
            const post = await this.prisma.socialPost.findUnique({
                where: { platform_externalPostId: { platform, externalPostId } },
            });
            if (post) {
                if (!isLive(post, now) || !post.propertyId)
                    return NO_MATCH;
                const keyword = post.keywords.find((k) => (0, exports.containsKeyword)(normalized, k));
                if (keyword) {
                    return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, keyword, via: 'post_keyword' };
                }
                if (post.matchAnyComment) {
                    return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, via: 'post_any_comment' };
                }
                return NO_MATCH;
            }
        }
        return this.matchGlobal(normalized);
    }
    async matchWhatsApp(input) {
        const normalized = (0, exports.normalizeForKeyword)(input.text);
        const now = new Date();
        const byExternalId = async (sourceType, externalPostId) => {
            const post = await this.prisma.socialPost.findUnique({
                where: {
                    platform_externalPostId: { platform: client_1.SocialPlatform.WHATSAPP, externalPostId },
                },
            });
            return post && post.sourceType === sourceType && isLive(post, now) && post.propertyId
                ? post
                : null;
        };
        if (input.referralSourceId) {
            const post = await byExternalId(client_1.PostSourceType.WA_CTWA_AD, input.referralSourceId);
            if (post)
                return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, via: 'ctwa' };
        }
        if (input.quotedStanzaId) {
            const post = await byExternalId(client_1.PostSourceType.WA_STATUS, input.quotedStanzaId);
            if (post) {
                const keyword = post.keywords.find((k) => (0, exports.containsKeyword)(normalized, k)) ?? null;
                if (keyword || post.matchAnyComment) {
                    return { ...NO_MATCH, propertyId: post.propertyId, socialPostId: post.id, keyword, via: 'status' };
                }
            }
        }
        if (normalized) {
            const campaigns = await this.prisma.socialPost.findMany({
                where: {
                    platform: client_1.SocialPlatform.WHATSAPP,
                    sourceType: client_1.PostSourceType.WA_KEYWORD,
                    isActive: true,
                    propertyId: { not: null },
                    OR: [{ waChannel: null }, { waChannel: input.lineCode }],
                },
            });
            const hits = campaigns
                .filter((p) => isLive(p, now))
                .map((p) => ({ post: p, keyword: p.keywords.find((k) => (0, exports.containsKeyword)(normalized, k)) }))
                .filter((h) => !!h.keyword);
            const distinct = [...new Set(hits.map((h) => h.post.propertyId))];
            if (distinct.length === 1) {
                const hit = hits[0];
                return { ...NO_MATCH, propertyId: hit.post.propertyId, socialPostId: hit.post.id, keyword: hit.keyword, via: 'wa_keyword' };
            }
            if (distinct.length > 1)
                return { ...NO_MATCH, ambiguousPropertyIds: distinct };
        }
        return this.matchGlobal(normalized);
    }
    async matchGlobal(normalized) {
        if (!normalized)
            return NO_MATCH;
        const properties = await this.prisma.property.findMany({
            where: exports.OFFERABLE_PROPERTY,
            select: { id: true, code: true, keywords: { where: { isActive: true }, select: { keyword: true } } },
        });
        const byCode = properties.filter((p) => p.code && (0, exports.containsKeyword)(normalized, p.code));
        if (byCode.length === 1) {
            return { ...NO_MATCH, propertyId: byCode[0].id, keyword: byCode[0].code, via: 'property_code' };
        }
        const byKeyword = properties
            .map((p) => ({ id: p.id, keyword: p.keywords.find((k) => (0, exports.containsKeyword)(normalized, k.keyword))?.keyword }))
            .filter((p) => !!p.keyword);
        if (byKeyword.length === 1) {
            return { ...NO_MATCH, propertyId: byKeyword[0].id, keyword: byKeyword[0].keyword, via: 'property_keyword' };
        }
        if (byKeyword.length > 1) {
            return { ...NO_MATCH, ambiguousPropertyIds: byKeyword.map((p) => p.id) };
        }
        return NO_MATCH;
    }
};
exports.KeywordMatcherService = KeywordMatcherService;
exports.KeywordMatcherService = KeywordMatcherService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], KeywordMatcherService);
//# sourceMappingURL=keyword-matcher.service.js.map
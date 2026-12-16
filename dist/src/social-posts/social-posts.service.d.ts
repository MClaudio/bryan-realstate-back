import { PostSourceType, SocialPlatform } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { KeywordMatcherService } from '../lead-capture/keyword-matcher.service';
import { CreateSocialPostDto, ListSocialPostsQuery, TestMatchDto, UpdateSocialPostDto } from './dto/social-post.dto';
export interface RecentPost {
    externalPostId: string;
    permalink: string | null;
    text: string | null;
    thumbnail: string | null;
    createdAt: string | null;
}
export declare const normalizePermalink: (url: string | null | undefined) => string;
export declare class SocialPostsService {
    private readonly prisma;
    private readonly n8n;
    private readonly matcher;
    private readonly logger;
    constructor(prisma: PrismaService, n8n: N8nClientService, matcher: KeywordMatcherService);
    list(query: ListSocialPostsQuery): Promise<{
        stats: {
            comments: number;
            matched: number;
            dmSent: number;
            dmFailed: number;
            leads: number;
        };
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        } | null;
        id: string;
        publicReplyVariants: string[];
        createdAt: Date;
        updatedAt: Date;
        propertyId: string | null;
        isActive: boolean;
        keywords: string[];
        startsAt: Date | null;
        endsAt: Date | null;
        platform: import("@prisma/client").$Enums.SocialPlatform;
        sourceType: import("@prisma/client").$Enums.PostSourceType;
        waChannel: import("@prisma/client").$Enums.WhatsappLineCode | null;
        externalPostId: string | null;
        permalink: string | null;
        matchAnyComment: boolean;
        dmTemplate: string | null;
        autoReplyEnabled: boolean;
        createdById: string | null;
    }[]>;
    create(dto: CreateSocialPostDto, userId: string | null): Promise<{
        id: string;
        publicReplyVariants: string[];
        createdAt: Date;
        updatedAt: Date;
        propertyId: string | null;
        isActive: boolean;
        keywords: string[];
        startsAt: Date | null;
        endsAt: Date | null;
        platform: import("@prisma/client").$Enums.SocialPlatform;
        sourceType: import("@prisma/client").$Enums.PostSourceType;
        waChannel: import("@prisma/client").$Enums.WhatsappLineCode | null;
        externalPostId: string | null;
        permalink: string | null;
        matchAnyComment: boolean;
        dmTemplate: string | null;
        autoReplyEnabled: boolean;
        createdById: string | null;
    }>;
    update(id: string, dto: UpdateSocialPostDto): Promise<{
        id: string;
        publicReplyVariants: string[];
        createdAt: Date;
        updatedAt: Date;
        propertyId: string | null;
        isActive: boolean;
        keywords: string[];
        startsAt: Date | null;
        endsAt: Date | null;
        platform: import("@prisma/client").$Enums.SocialPlatform;
        sourceType: import("@prisma/client").$Enums.PostSourceType;
        waChannel: import("@prisma/client").$Enums.WhatsappLineCode | null;
        externalPostId: string | null;
        permalink: string | null;
        matchAnyComment: boolean;
        dmTemplate: string | null;
        autoReplyEnabled: boolean;
        createdById: string | null;
    }>;
    remove(id: string): Promise<{
        ok: boolean;
    }>;
    resolvePost(platform: SocialPlatform, sourceType: PostSourceType, url?: string, externalPostId?: string): Promise<{
        externalPostId: string | null;
        permalink: string | null;
    }>;
    recent(platform: SocialPlatform): Promise<RecentPost[]>;
    testMatch(dto: TestMatchDto): Promise<{
        propertyCode: string | null;
        ambiguousCodes: string[];
        dmPreview: string | null;
        publicReplyExample: string;
        propertyId: string | null;
        socialPostId: string | null;
        keyword: string | null;
        via: import("../lead-capture/keyword-matcher.service").MatchVia | null;
        ambiguousPropertyIds: string[];
    }>;
    getPropertyKeywords(propertyId: string): Promise<string[]>;
    setPropertyKeywords(propertyId: string, keywords: string[]): Promise<string[]>;
    migratePropertyUrls(userId: string | null): Promise<{
        created: number;
        skipped: number;
        failed: {
            code: string;
            platform: string;
            reason: string;
        }[];
    }>;
    cleanKeywords(keywords: string[]): string[];
    private checkTiktokReplies;
    private checkSource;
    private ensureProperty;
    private uniqueError;
}

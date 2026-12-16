import { SocialPlatform } from '@prisma/client';
import { CreateSocialPostDto, ListSocialPostsQuery, PropertyKeywordsDto, TestMatchDto, UpdateSocialPostDto } from './dto/social-post.dto';
import { SocialPostsService } from './social-posts.service';
type AuthReq = {
    user?: {
        userId?: string;
    };
};
export declare class SocialPostsController {
    private readonly posts;
    constructor(posts: SocialPostsService);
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
    recent(platform: SocialPlatform): Promise<import("./social-posts.service").RecentPost[]>;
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
    migrate(req: AuthReq): Promise<{
        created: number;
        skipped: number;
        failed: {
            code: string;
            platform: string;
            reason: string;
        }[];
    }>;
    getKeywords(propertyId: string): Promise<string[]>;
    setKeywords(propertyId: string, dto: PropertyKeywordsDto): Promise<string[]>;
    create(req: AuthReq, dto: CreateSocialPostDto): Promise<{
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
}
export {};

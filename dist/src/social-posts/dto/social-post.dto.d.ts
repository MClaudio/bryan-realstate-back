import { PostSourceType, SocialPlatform, WhatsappLineCode } from '@prisma/client';
export declare class CreateSocialPostDto {
    platform: SocialPlatform;
    sourceType?: PostSourceType;
    url?: string;
    externalPostId?: string;
    propertyId: string;
    keywords: string[];
    matchAnyComment?: boolean;
    dmTemplate?: string | null;
    publicReplyVariants?: string[];
    autoReplyEnabled?: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    isActive?: boolean;
    waChannel?: WhatsappLineCode | null;
}
export declare class UpdateSocialPostDto {
    url?: string;
    externalPostId?: string;
    propertyId?: string;
    keywords?: string[];
    matchAnyComment?: boolean;
    dmTemplate?: string | null;
    publicReplyVariants?: string[];
    autoReplyEnabled?: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    isActive?: boolean;
    waChannel?: WhatsappLineCode | null;
}
export declare class TestMatchDto {
    platform: SocialPlatform;
    externalPostId?: string;
    text: string;
    authorName?: string;
}
export declare class PropertyKeywordsDto {
    keywords: string[];
}
export declare class ListSocialPostsQuery {
    platform?: SocialPlatform;
    propertyId?: string;
    active?: string;
}

import { Prisma, SocialPlatform, WhatsappLineCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export type MatchVia = 'post_keyword' | 'post_any_comment' | 'ctwa' | 'status' | 'wa_keyword' | 'property_keyword' | 'property_code';
export interface KeywordMatch {
    propertyId: string | null;
    socialPostId: string | null;
    keyword: string | null;
    via: MatchVia | null;
    ambiguousPropertyIds: string[];
}
export declare const OFFERABLE_PROPERTY: Prisma.PropertyWhereInput;
export declare const normalizeForKeyword: (value: string | null | undefined) => string;
export declare const containsKeyword: (normalizedText: string, keyword: string) => boolean;
export declare class KeywordMatcherService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    matchComment(platform: SocialPlatform, externalPostId: string | null, text: string): Promise<KeywordMatch>;
    matchWhatsApp(input: {
        lineCode: WhatsappLineCode;
        text: string;
        quotedStanzaId?: string | null;
        referralSourceId?: string | null;
    }): Promise<KeywordMatch>;
    private matchGlobal;
}

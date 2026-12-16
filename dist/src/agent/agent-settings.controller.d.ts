import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CompanyFaqDto, UpdateAgentSettingsDto, UpdateCompanyFaqDto } from './dto/agent-settings.dto';
export declare class AgentSettingsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private settingsRow;
    get(): Promise<{
        settings: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            botEnabled: boolean;
            publicReplyVariants: string[];
            aiModel: string;
            companyWaNumber: string | null;
            adminNotifyPhone: string | null;
            visitHours: Prisma.JsonValue | null;
            visitDurationMin: number;
            visitMarginMin: number;
            minNoticeHours: number;
            maxVisitsPerDay: number | null;
            nonWorkingDays: Date[];
            personaName: string;
            personaStyle: string | null;
            useTuDefault: boolean;
            maxEmojisPerMessage: number;
            defaultDmTemplate: string | null;
            tiktokReplyVariants: string[];
            guideMessages: Prisma.JsonValue | null;
            privacyNoticeUrl: string | null;
            chatwootBaseUrl: string | null;
            chatwootAccountId: number | null;
            commentWindowDays: number;
            alertsAuto: boolean;
            alertsMinLevel: import("@prisma/client").$Enums.MatchLevel;
            alertsSendHours: Prisma.JsonValue | null;
            alertsTemplateName: string | null;
            remindersEnabled: boolean;
            reminder24h: boolean;
            reminder2h: boolean;
            reminderTemplateName: string | null;
            followupsEnabled: boolean;
            followupAfterDays: number;
            followupMax: number;
            followupTemplateName: string | null;
        };
        faq: {
            isActive: boolean;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            topic: string;
            question: string;
            answer: string;
            updatedById: string | null;
        }[];
    }>;
    update(dto: UpdateAgentSettingsDto): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        botEnabled: boolean;
        publicReplyVariants: string[];
        aiModel: string;
        companyWaNumber: string | null;
        adminNotifyPhone: string | null;
        visitHours: Prisma.JsonValue | null;
        visitDurationMin: number;
        visitMarginMin: number;
        minNoticeHours: number;
        maxVisitsPerDay: number | null;
        nonWorkingDays: Date[];
        personaName: string;
        personaStyle: string | null;
        useTuDefault: boolean;
        maxEmojisPerMessage: number;
        defaultDmTemplate: string | null;
        tiktokReplyVariants: string[];
        guideMessages: Prisma.JsonValue | null;
        privacyNoticeUrl: string | null;
        chatwootBaseUrl: string | null;
        chatwootAccountId: number | null;
        commentWindowDays: number;
        alertsAuto: boolean;
        alertsMinLevel: import("@prisma/client").$Enums.MatchLevel;
        alertsSendHours: Prisma.JsonValue | null;
        alertsTemplateName: string | null;
        remindersEnabled: boolean;
        reminder24h: boolean;
        reminder2h: boolean;
        reminderTemplateName: string | null;
        followupsEnabled: boolean;
        followupAfterDays: number;
        followupMax: number;
        followupTemplateName: string | null;
    }>;
    createFaq(req: {
        user: {
            userId: string;
        };
    }, dto: CompanyFaqDto): Prisma.Prisma__CompanyFaqClient<{
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        topic: string;
        question: string;
        answer: string;
        updatedById: string | null;
    }, never, import("@prisma/client/runtime/client").DefaultArgs, Prisma.PrismaClientOptions>;
    updateFaq(req: {
        user: {
            userId: string;
        };
    }, id: string, dto: UpdateCompanyFaqDto): Promise<{
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        topic: string;
        question: string;
        answer: string;
        updatedById: string | null;
    }>;
    deleteFaq(id: string): Promise<{
        ok: boolean;
    }>;
    audit(all?: string): Prisma.PrismaPromise<{
        id: string;
        createdAt: Date;
        messageId: string | null;
        model: string | null;
        leadId: string | null;
        conversationId: string | null;
        latencyMs: number | null;
        toolsUsed: Prisma.JsonValue | null;
        validation: import("@prisma/client").$Enums.AiReplyValidation;
        violations: string[];
        fallbackUsed: boolean;
    }[]>;
}

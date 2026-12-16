import { MatchLevel } from '@prisma/client';
export declare class UpdateAgentSettingsDto {
    botEnabled?: boolean;
    aiModel?: string;
    companyWaNumber?: string | null;
    adminNotifyPhone?: string | null;
    visitHours?: Record<string, [string, string][]>;
    visitDurationMin?: number;
    visitMarginMin?: number;
    minNoticeHours?: number;
    maxVisitsPerDay?: number | null;
    nonWorkingDays?: string[];
    personaName?: string;
    personaStyle?: string | null;
    useTuDefault?: boolean;
    maxEmojisPerMessage?: number;
    defaultDmTemplate?: string | null;
    publicReplyVariants?: string[];
    tiktokReplyVariants?: string[];
    guideMessages?: Record<string, string>;
    styleExamples?: string[];
    privacyNoticeUrl?: string | null;
    chatwootBaseUrl?: string | null;
    chatwootAccountId?: number | null;
    commentWindowDays?: number;
    alertsAuto?: boolean;
    alertsMinLevel?: MatchLevel;
    alertsSendHours?: Record<string, [string, string][]>;
    alertsTemplateName?: string | null;
    remindersEnabled?: boolean;
    reminder24h?: boolean;
    reminder2h?: boolean;
    reminderTemplateName?: string | null;
    followupsEnabled?: boolean;
    followupAfterDays?: number;
    followupMax?: number;
    followupTemplateName?: string | null;
}
export declare const FAQ_TOPICS: readonly ["oficina", "ubicacion", "zonas", "pagos", "proceso_compra", "visitas", "otros"];
export declare class CompanyFaqDto {
    topic: string;
    question: string;
    answer: string;
    isActive?: boolean;
    sortOrder?: number;
}
export declare class UpdateCompanyFaqDto {
    topic?: string;
    question?: string;
    answer?: string;
    isActive?: boolean;
    sortOrder?: number;
}

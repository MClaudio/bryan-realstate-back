import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertTrigger, AlertsPreference, MatchLevel, Prisma } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FilesService } from '../files/files.service';
import { PropertyAlertMessageAiService } from '../ai/property-alert-message-ai.service';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
import type { ContactPreferences } from '../agent/client-profile';
import { AlertFacts } from './alert-message';
declare const PROPERTY_SELECT: {
    id: true;
    code: true;
    address: true;
    propertyType: true;
    status: true;
    isPublic: true;
    deletedAt: true;
    referenceSector: true;
    landArea: true;
    constructionArea: true;
    price: true;
    hasBasicServices: true;
    basicServices: true;
    publicShortDescription: true;
    alertMessageText: true;
    alertMessageHash: true;
    alertsAutoSentAt: true;
    advisorId: true;
    city: {
        select: {
            name: true;
        };
    };
    files: {
        where: {
            fileType: "image";
        };
        orderBy: {
            sortOrder: "asc";
        };
        take: number;
        select: {
            file: {
                select: {
                    id: true;
                    path: true;
                };
            };
        };
    };
};
type PropertyRow = Prisma.PropertyGetPayload<{
    select: typeof PROPERTY_SELECT;
}>;
export type ExclusionReason = 'opted_out' | 'blacklist' | 'sin_telefono' | 'ya_avisado';
export interface Candidate {
    clientId: string;
    name: string;
    phoneMasked: string | null;
    level: MatchLevel;
    score: number;
    explanation: string;
    preference: AlertsPreference;
    excludedReason: ExclusionReason | null;
    restrictedUntil: string | null;
    prefs: ContactPreferences | null;
    phone: string | null;
}
export declare class PropertyAlertsService implements OnModuleInit, OnModuleDestroy {
    private readonly config;
    private readonly prisma;
    private readonly n8n;
    private readonly notifications;
    private readonly files;
    private readonly ai;
    private readonly recommendations;
    private readonly guard;
    private readonly redis;
    private readonly logger;
    private queue?;
    private worker?;
    constructor(config: ConfigService, prisma: PrismaService, n8n: N8nClientService, notifications: NotificationsService, files: FilesService, ai: PropertyAlertMessageAiService, recommendations: RecommendationsQueueService, guard: ContactGuardService, redis: Redis);
    onModuleInit(): void;
    onModuleDestroy(): Promise<void>;
    private loadProperty;
    private assertPublishable;
    private imageUrl;
    message(p: PropertyRow, regenerate?: boolean): Promise<{
        text: string;
        aiGenerated: boolean;
        facts: AlertFacts;
    }>;
    private settings;
    candidates(propertyId: string): Promise<Candidate[]>;
    preview(propertyId: string): Promise<{
        property: {
            id: string;
            code: string;
            address: string;
        };
        message: {
            text: string;
            aiGenerated: boolean;
            imageUrl: string | null;
            buttons: readonly ["Quiero más info", "No me interesa", "No deseo recibir avisos"];
            templateName: string;
            previewFor: string | null;
            preview: string;
        };
        groups: {
            ALTO: {
                clientId: string;
                name: string;
                phoneMasked: string | null;
                level: MatchLevel;
                score: number;
                explanation: string;
                preference: AlertsPreference;
                excludedReason: ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
            MEDIO: {
                clientId: string;
                name: string;
                phoneMasked: string | null;
                level: MatchLevel;
                score: number;
                explanation: string;
                preference: AlertsPreference;
                excludedReason: ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
            BAJO: {
                clientId: string;
                name: string;
                phoneMasked: string | null;
                level: MatchLevel;
                score: number;
                explanation: string;
                preference: AlertsPreference;
                excludedReason: ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
        };
        excluded: {
            clientId: string;
            name: string;
            phoneMasked: string | null;
            level: MatchLevel;
            score: number;
            explanation: string;
            preference: AlertsPreference;
            excludedReason: ExclusionReason | null;
            restrictedUntil: string | null;
        }[];
        schedule: {
            immediate: boolean;
            firstAt: string;
        };
        lastBatch: ({
            sentBy: {
                firstName: string;
                lastName: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            propertyId: string;
            total: number;
            sent: number;
            trigger: import("@prisma/client").$Enums.AlertTrigger;
            failed: number;
            skipped: number;
            aiGenerated: boolean;
            sentById: string | null;
            messageText: string;
            editedById: string | null;
            scheduledFor: Date | null;
            cancelledAt: Date | null;
            finishedAt: Date | null;
        }) | null;
    }>;
    regenerate(propertyId: string): Promise<{
        text: string;
        aiGenerated: boolean;
        preview: string;
    }>;
    send(propertyId: string, input: {
        messageText: string;
        clientIds: string[];
    }, userId: string | null, trigger: AlertTrigger): Promise<{
        batchId: string;
        total: number;
        skipped: number;
        immediate: boolean;
        firstAt: string;
        scheduledLater: number;
    }>;
    private enqueue;
    onPropertyRecomputed(propertyId: string): Promise<void>;
    private process;
    private bump;
    private finalize;
    private qualityIsPoor;
    private warnQualityOnce;
    recover(): Promise<void>;
    listBatches(propertyId: string): Prisma.PrismaPromise<({
        sentBy: {
            firstName: string;
            lastName: string;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        propertyId: string;
        total: number;
        sent: number;
        trigger: import("@prisma/client").$Enums.AlertTrigger;
        failed: number;
        skipped: number;
        aiGenerated: boolean;
        sentById: string | null;
        messageText: string;
        editedById: string | null;
        scheduledFor: Date | null;
        cancelledAt: Date | null;
        finishedAt: Date | null;
    })[]>;
    batchDetail(propertyId: string, batchId: string): Promise<{
        imageUrl: string | null;
        buttons: readonly ["Quiero más info", "No me interesa", "No deseo recibir avisos"];
        preview: string;
        alerts: {
            client: {
                id: string;
                name: string;
                phoneMasked: string | null;
            };
            id: string;
            createdAt: Date;
            updatedAt: Date;
            clientId: string;
            propertyId: string;
            status: import("@prisma/client").$Enums.PropertyAlertStatus;
            sentAt: Date | null;
            leadId: string | null;
            readAt: Date | null;
            trigger: import("@prisma/client").$Enums.AlertTrigger;
            batchId: string | null;
            matchLevel: import("@prisma/client").$Enums.MatchLevel;
            matchScore: number;
            skipReason: string | null;
            errorReason: string | null;
            scheduledAt: Date | null;
            deliveredAt: Date | null;
            repliedAt: Date | null;
            templateName: string | null;
            messageExternalId: string | null;
        }[];
        sentBy: {
            firstName: string;
            lastName: string;
        } | null;
        id: string;
        createdAt: Date;
        propertyId: string;
        total: number;
        sent: number;
        trigger: import("@prisma/client").$Enums.AlertTrigger;
        failed: number;
        skipped: number;
        aiGenerated: boolean;
        sentById: string | null;
        messageText: string;
        editedById: string | null;
        scheduledFor: Date | null;
        cancelledAt: Date | null;
        finishedAt: Date | null;
    }>;
    cancelBatch(propertyId: string, batchId: string): Promise<{
        cancelled: number;
    }>;
}
export {};

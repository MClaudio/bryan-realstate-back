import { PropertyAlertsService } from './property-alerts.service';
declare class SendAlertDto {
    messageText: string;
    clientIds: string[];
}
type AuthReq = {
    user: {
        userId: string;
    };
};
export declare class PropertyAlertsController {
    private readonly alerts;
    constructor(alerts: PropertyAlertsService);
    preview(id: string): Promise<{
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
                level: import("@prisma/client").MatchLevel;
                score: number;
                explanation: string;
                preference: import("@prisma/client").AlertsPreference;
                excludedReason: import("./property-alerts.service").ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
            MEDIO: {
                clientId: string;
                name: string;
                phoneMasked: string | null;
                level: import("@prisma/client").MatchLevel;
                score: number;
                explanation: string;
                preference: import("@prisma/client").AlertsPreference;
                excludedReason: import("./property-alerts.service").ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
            BAJO: {
                clientId: string;
                name: string;
                phoneMasked: string | null;
                level: import("@prisma/client").MatchLevel;
                score: number;
                explanation: string;
                preference: import("@prisma/client").AlertsPreference;
                excludedReason: import("./property-alerts.service").ExclusionReason | null;
                restrictedUntil: string | null;
            }[];
        };
        excluded: {
            clientId: string;
            name: string;
            phoneMasked: string | null;
            level: import("@prisma/client").MatchLevel;
            score: number;
            explanation: string;
            preference: import("@prisma/client").AlertsPreference;
            excludedReason: import("./property-alerts.service").ExclusionReason | null;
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
            trigger: import("@prisma/client").$Enums.AlertTrigger;
            failed: number;
            skipped: number;
            sent: number;
            aiGenerated: boolean;
            sentById: string | null;
            messageText: string;
            editedById: string | null;
            scheduledFor: Date | null;
            cancelledAt: Date | null;
            finishedAt: Date | null;
        }) | null;
    }>;
    regenerate(id: string): Promise<{
        text: string;
        aiGenerated: boolean;
        preview: string;
    }>;
    send(req: AuthReq, id: string, dto: SendAlertDto): Promise<{
        batchId: string;
        total: number;
        skipped: number;
        immediate: boolean;
        firstAt: string;
        scheduledLater: number;
    }>;
    list(id: string): import("@prisma/client").Prisma.PrismaPromise<({
        sentBy: {
            firstName: string;
            lastName: string;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        propertyId: string;
        total: number;
        trigger: import("@prisma/client").$Enums.AlertTrigger;
        failed: number;
        skipped: number;
        sent: number;
        aiGenerated: boolean;
        sentById: string | null;
        messageText: string;
        editedById: string | null;
        scheduledFor: Date | null;
        cancelledAt: Date | null;
        finishedAt: Date | null;
    })[]>;
    detail(id: string, batchId: string): Promise<{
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
            status: import("@prisma/client").$Enums.PropertyAlertStatus;
            propertyId: string;
            readAt: Date | null;
            trigger: import("@prisma/client").$Enums.AlertTrigger;
            leadId: string | null;
            sentAt: Date | null;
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
        trigger: import("@prisma/client").$Enums.AlertTrigger;
        failed: number;
        skipped: number;
        sent: number;
        aiGenerated: boolean;
        sentById: string | null;
        messageText: string;
        editedById: string | null;
        scheduledFor: Date | null;
        cancelledAt: Date | null;
        finishedAt: Date | null;
    }>;
    cancel(id: string, batchId: string): Promise<{
        cancelled: number;
    }>;
}
export {};

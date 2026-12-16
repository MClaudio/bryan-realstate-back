import { RecommendationsService } from './recommendations.service';
import { RateMatchDto } from './dto/rate-match.dto';
import { RecommendationsSchedulerService } from './recommendations-scheduler.service';
export declare class RecommendationsController {
    private readonly service;
    private readonly scheduler;
    constructor(service: RecommendationsService, scheduler: RecommendationsSchedulerService);
    sync(req: {
        user?: {
            userId?: string;
        };
    }): {
        started: boolean;
        alreadyRunning: boolean;
    };
    listForProperty(propertyId: string): Promise<{
        matches: {
            liked: boolean;
            alreadyInterested: boolean;
            client: {
                firstName: string;
                lastName: string;
                phone: string;
                id: string;
                notes: string | null;
                interestDescription: string | null;
            };
            level: import("@prisma/client").$Enums.MatchLevel;
            score: number;
            matched: string[];
            unconfirmed: string[];
            explanation: string;
            calculatedAt: Date;
        }[];
        discarded: {
            client: {
                firstName: string;
                lastName: string;
                phone: string;
                id: string;
            };
            createdAt: Date;
            clientId: string;
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
        }[];
    }>;
    recomputeProperty(propertyId: string): Promise<{
        matches: {
            liked: boolean;
            alreadyInterested: boolean;
            client: {
                firstName: string;
                lastName: string;
                phone: string;
                id: string;
                notes: string | null;
                interestDescription: string | null;
            };
            level: import("@prisma/client").$Enums.MatchLevel;
            score: number;
            matched: string[];
            unconfirmed: string[];
            explanation: string;
            calculatedAt: Date;
        }[];
        discarded: {
            client: {
                firstName: string;
                lastName: string;
                phone: string;
                id: string;
            };
            createdAt: Date;
            clientId: string;
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
        }[];
        summary: import("./match-engine.service").RecomputeSummary;
    }>;
    rate(propertyId: string, clientId: string, dto: RateMatchDto, req: {
        user?: {
            userId?: string;
        };
    }): Promise<{
        feedback: {
            id: string;
            createdAt: Date;
            userId: string | null;
            clientId: string;
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            deletedAt: Date | null;
            propertyId: string;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
            interestLevel: import("@prisma/client").$Enums.InterestLevel | null;
            aiReason: string | null;
            clientInterest: string | null;
            propertySummary: import("@prisma/client/runtime/client").JsonValue | null;
        };
        removed: boolean;
    }>;
    clearRating(propertyId: string, clientId: string): Promise<{
        cleared: number;
    }>;
    registerInterest(propertyId: string, clientId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        clientId: string;
        propertyId: string;
        interestLevel: import("@prisma/client").$Enums.InterestLevel;
        interestDate: Date;
        source: import("@prisma/client").$Enums.InterestSource;
    }>;
    listForClient(clientId: string): Promise<{
        property: {
            city: {
                name: string;
            } | null;
            id: string;
            code: string;
            referenceSector: string | null;
            constructionArea: import("@prisma/client-runtime-utils").Decimal;
            landArea: import("@prisma/client-runtime-utils").Decimal;
            propertyType: import("@prisma/client").$Enums.PropertyType;
            price: import("@prisma/client-runtime-utils").Decimal;
        };
        level: import("@prisma/client").$Enums.MatchLevel;
        score: number;
        matched: string[];
        unconfirmed: string[];
        explanation: string;
        calculatedAt: Date;
    }[]>;
    getCriteria(clientId: string): Promise<{
        updatedAt: Date;
        clientId: string;
        intent: import("@prisma/client").$Enums.CriteriaIntent;
        topographies: import("@prisma/client").$Enums.Topography[];
        zones: import("@prisma/client").$Enums.Zone[];
        uses: string[];
        acceptedTypes: import("@prisma/client").$Enums.PropertyType[];
        genericType: boolean;
        acceptedCities: string[];
        excludedCities: string[];
        acceptedSectors: string[];
        maxMinutesCenter: number | null;
        nearCenter: boolean;
        minLandM2: import("@prisma/client-runtime-utils").Decimal | null;
        maxLandM2: import("@prisma/client-runtime-utils").Decimal | null;
        minConstructionM2: import("@prisma/client-runtime-utils").Decimal | null;
        minBudgetUsd: import("@prisma/client-runtime-utils").Decimal | null;
        maxBudgetUsd: import("@prisma/client-runtime-utils").Decimal | null;
        requiredServices: string[];
        wantedFeatures: string[];
        method: string;
        extractorVersion: string;
        sourceHash: string;
        criteriaHash: string;
        matchedHash: string | null;
        aiNotes: string | null;
        extractedAt: Date;
    } | null>;
    refreshClient(clientId: string): Promise<{
        extraction: import("./client-criteria.service").ExtractionSummary;
        summary: import("./match-engine.service").RecomputeSummary;
        criteria: {
            updatedAt: Date;
            clientId: string;
            intent: import("@prisma/client").$Enums.CriteriaIntent;
            topographies: import("@prisma/client").$Enums.Topography[];
            zones: import("@prisma/client").$Enums.Zone[];
            uses: string[];
            acceptedTypes: import("@prisma/client").$Enums.PropertyType[];
            genericType: boolean;
            acceptedCities: string[];
            excludedCities: string[];
            acceptedSectors: string[];
            maxMinutesCenter: number | null;
            nearCenter: boolean;
            minLandM2: import("@prisma/client-runtime-utils").Decimal | null;
            maxLandM2: import("@prisma/client-runtime-utils").Decimal | null;
            minConstructionM2: import("@prisma/client-runtime-utils").Decimal | null;
            minBudgetUsd: import("@prisma/client-runtime-utils").Decimal | null;
            maxBudgetUsd: import("@prisma/client-runtime-utils").Decimal | null;
            requiredServices: string[];
            wantedFeatures: string[];
            method: string;
            extractorVersion: string;
            sourceHash: string;
            criteriaHash: string;
            matchedHash: string | null;
            aiNotes: string | null;
            extractedAt: Date;
        } | null;
        matches: {
            property: {
                city: {
                    name: string;
                } | null;
                id: string;
                code: string;
                referenceSector: string | null;
                constructionArea: import("@prisma/client-runtime-utils").Decimal;
                landArea: import("@prisma/client-runtime-utils").Decimal;
                propertyType: import("@prisma/client").$Enums.PropertyType;
                price: import("@prisma/client-runtime-utils").Decimal;
            };
            level: import("@prisma/client").$Enums.MatchLevel;
            score: number;
            matched: string[];
            unconfirmed: string[];
            explanation: string;
            calculatedAt: Date;
        }[];
    }>;
}

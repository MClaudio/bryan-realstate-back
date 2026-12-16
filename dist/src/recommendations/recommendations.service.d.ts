import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ClientCriteriaService } from './client-criteria.service';
import { MatchEngineService } from './match-engine.service';
import { RateMatchDto } from './dto/rate-match.dto';
export declare class RecommendationsService {
    private readonly prisma;
    private readonly criteriaService;
    private readonly matchEngine;
    constructor(prisma: PrismaService, criteriaService: ClientCriteriaService, matchEngine: MatchEngineService);
    private assertProperty;
    listForProperty(propertyId: string): Promise<{
        matches: {
            liked: boolean;
            alreadyInterested: boolean;
            client: {
                id: string;
                firstName: string;
                lastName: string;
                phone: string;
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
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            client: {
                id: string;
                firstName: string;
                lastName: string;
                phone: string;
            };
            createdAt: Date;
            clientId: string;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
        }[];
    }>;
    recomputeProperty(propertyId: string): Promise<{
        matches: {
            liked: boolean;
            alreadyInterested: boolean;
            client: {
                id: string;
                firstName: string;
                lastName: string;
                phone: string;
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
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            client: {
                id: string;
                firstName: string;
                lastName: string;
                phone: string;
            };
            createdAt: Date;
            clientId: string;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
        }[];
        summary: import("./match-engine.service").RecomputeSummary;
    }>;
    listForClient(clientId: string): Promise<{
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            referenceSector: string | null;
            constructionArea: Prisma.Decimal;
            landArea: Prisma.Decimal;
            propertyType: import("@prisma/client").$Enums.PropertyType;
            price: Prisma.Decimal;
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
        minLandM2: Prisma.Decimal | null;
        maxLandM2: Prisma.Decimal | null;
        minConstructionM2: Prisma.Decimal | null;
        minBudgetUsd: Prisma.Decimal | null;
        maxBudgetUsd: Prisma.Decimal | null;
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
            minLandM2: Prisma.Decimal | null;
            maxLandM2: Prisma.Decimal | null;
            minConstructionM2: Prisma.Decimal | null;
            minBudgetUsd: Prisma.Decimal | null;
            maxBudgetUsd: Prisma.Decimal | null;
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
                id: string;
                city: {
                    name: string;
                } | null;
                code: string;
                referenceSector: string | null;
                constructionArea: Prisma.Decimal;
                landArea: Prisma.Decimal;
                propertyType: import("@prisma/client").$Enums.PropertyType;
                price: Prisma.Decimal;
            };
            level: import("@prisma/client").$Enums.MatchLevel;
            score: number;
            matched: string[];
            unconfirmed: string[];
            explanation: string;
            calculatedAt: Date;
        }[];
    }>;
    rate(propertyId: string, clientId: string, dto: RateMatchDto, userId: string | null): Promise<{
        feedback: {
            reason: import("@prisma/client").$Enums.FeedbackReason | null;
            id: string;
            createdAt: Date;
            clientId: string;
            propertyId: string;
            deletedAt: Date | null;
            userId: string | null;
            rating: import("@prisma/client").$Enums.FeedbackRating;
            comment: string | null;
            interestLevel: import("@prisma/client").$Enums.InterestLevel | null;
            aiReason: string | null;
            clientInterest: string | null;
            propertySummary: Prisma.JsonValue | null;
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
        clientId: string;
        source: import("@prisma/client").$Enums.InterestSource;
        propertyId: string;
        notes: string | null;
        interestLevel: import("@prisma/client").$Enums.InterestLevel;
        interestDate: Date;
    }>;
}

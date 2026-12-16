import { ClientCriteria, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ClientCriteriaAiService } from '../ai/client-criteria-ai.service';
import { ClientCriteriaData, ParseContext, ParseResult } from './criteria.types';
export declare const PARSER_VERSION = "parser-v3";
export declare const sourceHashOf: (interest: string | null | undefined, notes: string | null | undefined) => string;
export declare const criteriaHashOf: (criteria: ClientCriteriaData) => string;
export declare const mergeAiCriteria: (raw: Record<string, unknown>, rules: ParseResult, text: string, context: ParseContext) => {
    criteria: ClientCriteriaData;
    rejected: string[];
};
export declare const sanitizeCriteria: (criteria: ClientCriteriaData) => ClientCriteriaData;
export declare const criteriaFromRow: (row: ClientCriteria) => ClientCriteriaData;
export interface ExtractionSummary {
    extracted: number;
    byRules: number;
    byAi: number;
    aiCalls: number;
    aiFailed: number;
    cleared: number;
    errors: number;
    changedClientIds: string[];
}
export declare class ClientCriteriaService {
    private readonly prisma;
    private readonly ai;
    private readonly logger;
    private contextCache;
    constructor(prisma: PrismaService, ai: ClientCriteriaAiService);
    extractorVersion(): string;
    getContext(): Promise<ParseContext>;
    private clientSelect;
    findClientsNeedingExtraction(): Promise<string[]>;
    private needsExtraction;
    extractClients(clientIds: string[], options?: {
        force?: boolean;
    }): Promise<ExtractionSummary>;
    getForClient(clientId: string): Promise<{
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
}

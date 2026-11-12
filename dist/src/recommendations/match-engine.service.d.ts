import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { PropertyMatchData } from './criteria.types';
export declare const propertyMatchSelect: {
    id: true;
    status: true;
    deletedAt: true;
    propertyType: true;
    referenceSector: true;
    address: true;
    landArea: true;
    constructionArea: true;
    topography: true;
    zone: true;
    basicServices: true;
    hasBasicServices: true;
    cityTime: true;
    price: true;
    features: true;
    observations: true;
    recommendationHash: true;
    advisorId: true;
    code: true;
    city: {
        select: {
            name: true;
        };
    };
};
type PropertyRow = Prisma.PropertyGetPayload<{
    select: typeof propertyMatchSelect;
}>;
export declare const toPropertyMatchData: (row: PropertyRow) => PropertyMatchData;
export declare const propertyMatchHash: (data: PropertyMatchData) => string;
export declare const clientMatchHash: (criteriaHash: string) => string;
export interface RecomputeSummary {
    created: number;
    updated: number;
    deleted: number;
    total: number;
    newAlto: string[];
}
export declare class MatchEngineService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    recomputeProperty(propertyId: string, options?: {
        onlyIfChanged?: boolean;
    }): Promise<RecomputeSummary>;
    recomputeClient(clientId: string): Promise<RecomputeSummary>;
    private save;
    findPropertiesToRecompute(): Promise<string[]>;
    findClientsToRecompute(): Promise<string[]>;
}
export {};

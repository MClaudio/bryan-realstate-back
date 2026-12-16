import type { CriteriaIntent, PropertyType, Topography, Zone } from '@prisma/client';
export interface ClientCriteriaData {
    intent: CriteriaIntent;
    acceptedTypes: PropertyType[];
    genericType: boolean;
    acceptedCities: string[];
    excludedCities: string[];
    acceptedSectors: string[];
    maxMinutesCenter: number | null;
    nearCenter: boolean;
    minLandM2: number | null;
    maxLandM2: number | null;
    minConstructionM2: number | null;
    minBudgetUsd: number | null;
    maxBudgetUsd: number | null;
    topographies: Topography[];
    zones: Zone[];
    requiredServices: string[];
    uses: string[];
    wantedFeatures: string[];
}
export declare const emptyCriteria: () => ClientCriteriaData;
export interface ParseContext {
    cities: string[];
    sectors: string[];
}
export interface ParseResult {
    criteria: ClientCriteriaData;
    ambiguities: string[];
    knownNumbers: number[];
}
export interface PropertyMatchData {
    id: string;
    type: PropertyType;
    city: string | null;
    sector: string | null;
    landArea: number | null;
    constructionArea: number | null;
    topography: Topography | null;
    zone: Zone | null;
    services: string[];
    cityTime: number | null;
    price: number | null;
    text: string;
}

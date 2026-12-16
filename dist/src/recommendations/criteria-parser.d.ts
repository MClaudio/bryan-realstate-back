import type { PropertyType, Topography, Zone } from '@prisma/client';
import { ClientCriteriaData, ParseContext, ParseResult } from './criteria.types';
export declare const expandAreaThousands: (text: string) => string;
export declare const parseMoney: (text: string) => {
    max: number | null;
    min: number | null;
    ambiguous: string[];
    values: number[];
};
export declare const AREA_PATTERN: RegExp;
export declare const parseArea: (text: string) => {
    minLand: number | null;
    maxLand: number | null;
    minConstruction: number | null;
    values: number[];
};
export declare const firstAreaInText: (text: string) => number | null;
export declare const parseTypes: (text: string) => {
    types: PropertyType[];
    generic: boolean;
    uses: string[];
    features: string[];
};
export declare const parseIntent: (text: string) => {
    intent: ClientCriteriaData["intent"];
    ambiguous: boolean;
};
export declare const parseLocation: (text: string, originalText: string, context: ParseContext) => {
    cities: string[];
    excluded: string[];
    sectors: string[];
    maxMinutes: number | null;
    nearCenter: boolean;
    ambiguous: string[];
};
export declare const parseTopography: (text: string) => Topography[];
export declare const parseZones: (text: string) => Zone[];
export declare const SERVICE_PATTERNS: Record<string, RegExp>;
export declare const parseServices: (text: string) => string[];
export declare const USE_PATTERNS: Record<string, RegExp>;
export declare const parseUses: (text: string) => string[];
export declare const FEATURE_PATTERNS: Record<string, RegExp>;
export declare const parseFeatures: (text: string) => string[];
export declare const parseClientCriteria: (interestDescription: string | null | undefined, notes: string | null | undefined, context: ParseContext) => ParseResult;

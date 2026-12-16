import type { MatchLevel } from '@prisma/client';
import type { ClientCriteriaData, PropertyMatchData } from './criteria.types';
export declare const MATCH_RULES_VERSION = "match-v3";
export declare const AREA_TOLERANCE = 0.9;
export interface MatchResult {
    level: MatchLevel;
    score: number;
    matched: string[];
    unconfirmed: string[];
    explanation: string;
}
export declare const normalizePropertyServices: (basicServices: unknown, text: string) => string[];
export declare const evaluateMatch: (property: PropertyMatchData, criteria: ClientCriteriaData) => MatchResult | null;

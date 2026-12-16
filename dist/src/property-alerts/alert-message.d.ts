import { PropertyType } from '@prisma/client';
export declare const MAX_ALERT_CHARS = 450;
export interface AlertFacts {
    codigo: string;
    tipo: string;
    canton: string | null;
    sector: string | null;
    area_terreno_m2: number | null;
    area_construccion_m2: number | null;
    precio_usd: number | null;
    servicios: string[];
    descripcion: string | null;
}
export declare const buildAlertFacts: (p: {
    code: string;
    propertyType: PropertyType;
    city?: {
        name: string;
    } | null;
    referenceSector?: string | null;
    landArea?: unknown;
    constructionArea?: unknown;
    price?: unknown;
    hasBasicServices?: boolean;
    basicServices?: unknown;
    publicShortDescription?: string | null;
}) => AlertFacts;
export declare const factsHash: (f: AlertFacts) => string;
export declare function fallbackAlertText(f: AlertFacts): string;
export declare const toTemplateVariable: (text: string) => string;
export declare function validateAlertText(text: string, facts: AlertFacts): {
    ok: boolean;
    text: string;
    violations: string[];
};
export declare const renderAlertPreview: (firstName: string | null, content: string) => string;
export declare const ALERT_BUTTONS: readonly ["Quiero más info", "No me interesa", "No deseo recibir avisos"];

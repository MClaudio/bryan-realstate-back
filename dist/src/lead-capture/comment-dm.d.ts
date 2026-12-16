import { PropertyType } from '@prisma/client';
export declare const DM_VARIABLES: readonly ["nombre", "codigo", "tipo", "canton", "area", "precio", "servicios", "link_whatsapp"];
export declare const DEFAULT_DM_TEMPLATE: string;
export declare const DEFAULT_PUBLIC_REPLIES: string[];
export declare function validateDmTemplate(template: string | null | undefined): string | null;
export interface DmProperty {
    code: string;
    propertyType: PropertyType;
    cityName: string | null;
    referenceSector: string | null;
    landArea: number | null;
    constructionArea: number | null;
    price: number;
    basicServices: string[];
}
export declare const whatsappLink: (companyNumber: string | null | undefined, code: string | null, ref: string) => string | null;
export declare function renderDm(template: string | null | undefined, input: {
    authorName: string | null;
    property: DmProperty;
    link: string | null;
}): string;
export declare function renderAmbiguousDm(authorName: string | null, options: DmProperty[], link: string | null): string;
export declare const pickVariant: (variants: string[] | null | undefined, fallback: string[]) => string;
export declare const TIKTOK_VARIABLES: readonly ["usuario", "ref_code"];
export declare const DEFAULT_TIKTOK_REPLIES: string[];
export declare function validateTiktokReply(template: string): string | null;
export declare function renderTiktokReply(template: string, input: {
    username: string | null;
    refCode: string;
}): string;

export declare const PROFILE_FIELDS: readonly ["tipo", "zonas", "presupuesto_min", "presupuesto_max", "uso", "area_min_m2", "servicios", "caracteristicas", "plazo", "pago", "familia", "descartes", "otros"];
export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type ClientProfile = Partial<Record<ProfileField, string | number | string[]>>;
export interface InterestFact {
    field: ProfileField;
    value: string | number | string[];
}
export declare const BLOCK_START = "\u2014 Captado por el asistente";
export declare const BLOCK_END = "\u2014 Fin de lo captado por el asistente \u2014";
export declare function mergeProfile(current: ClientProfile | null | undefined, facts: InterestFact[]): {
    profile: ClientProfile;
    changed: string[];
};
export declare const profileHash: (profile: ClientProfile) => string;
export declare function renderProfile(p: ClientProfile): string;
export declare function upsertAssistantBlock(existing: string | null | undefined, profile: ClientProfile, now?: Date): string;
export declare function appendAssistantNote(notes: string | null | undefined, text: string, quote: string | null, now?: Date): string;
export interface ContactPreferences {
    no_contact_windows?: {
        days: number[];
        from: string;
        to: string;
    }[];
    allowed_days?: number[];
    preferred_channel?: 'whatsapp' | 'llamada' | 'correo';
    no_calls?: boolean;
    no_contact_until?: string;
}
export declare function sanitizePreferences(input: unknown): ContactPreferences;
export declare function mergePreferences(a: unknown, b: ContactPreferences): ContactPreferences;
export declare function preferencesSummary(p: ContactPreferences | null | undefined): string | null;

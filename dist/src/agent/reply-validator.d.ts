export declare const ALLOWED_INTENTS: readonly ["saludo", "propiedades", "detalle_propiedad", "empresa", "disponibilidad", "agendar", "datos_cliente", "avisos", "traspaso", "fuera_de_alcance", "sin_dato", "despedida"];
export type AgentIntent = (typeof ALLOWED_INTENTS)[number];
export declare const FORBIDDEN_PHRASES: string[];
export interface ValidateReplyInput {
    reply: string;
    intent?: string;
    facts: unknown[];
    maxEmojisPerMessage?: number;
    allowedHosts: string[];
    previousBotMessage?: string | null;
}
export interface ValidateReplyResult {
    status: 'OK' | 'CORRECTED' | 'BLOCKED';
    messages: string[];
    violations: string[];
}
export declare const numbersIn: (text: string) => Set<number>;
export declare const claimsBooking: (reply: string) => boolean;
export declare const flattenFacts: (facts: unknown[]) => string;
export declare const stripInternalCodes: (text: string, factsText?: string) => {
    text: string;
    removed: boolean;
};
export declare const splitMessages: (text: string) => string[];
export declare const findSecrets: (text: string) => string[];
export declare function hardChecks(input: {
    reply: string;
    intent?: string;
    factsText: string;
    allowedHosts: string[];
}): {
    reply: string;
    codesRemoved: boolean;
    blocking: string[];
};
export declare function detectHints(input: {
    reply: string;
    intent?: string;
    factsText: string;
    previousBotMessage?: string | null;
}): string[];
export declare function finalizeMessages(reply: string, maxEmojisPerMessage?: number): {
    messages: string[];
    emojisTrimmed: boolean;
};
export declare function validateReply(input: ValidateReplyInput): ValidateReplyResult;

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
export declare const splitMessages: (text: string) => string[];
export declare function validateReply(input: ValidateReplyInput): ValidateReplyResult;

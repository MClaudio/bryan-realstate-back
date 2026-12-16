import type { ConfigType } from '@nestjs/config';
import OpenAI from 'openai';
import aiConfig from './ai.config';
export type AuditVerdict = 'PASS' | 'FIX' | 'BLOCK';
export declare const AUDIT_RULES: readonly ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8"];
export interface AuditIssue {
    rule: string;
    quote: string;
    reason: string;
}
export interface ReplyAuditInput {
    respuesta: string;
    intencion: string | null;
    fuentes: {
        herramientas: unknown[];
        cliente: unknown;
        propiedad_de_interes: unknown;
        dicho_antes: string[];
    };
    mensajes_del_cliente: string[];
    pistas: string[];
}
export interface ReplyAuditResult {
    verdict: AuditVerdict;
    fixedReply: string;
    issues: AuditIssue[];
    handoffReply: string;
    advisorNote: string;
    model: string;
    latencyMs: number;
}
export interface HandoffMessageInput {
    nombre: string | null;
    mensajes_del_cliente: string[];
    dicho_antes: string[];
}
export declare class ReplyAuditorAiService {
    private readonly config;
    private readonly logger;
    private client;
    constructor(config: ConfigType<typeof aiConfig>);
    isEnabled(): boolean;
    setClient(client: OpenAI): void;
    private modelFor;
    private complete;
    audit(input: ReplyAuditInput, agentModel?: string | null): Promise<ReplyAuditResult | null>;
    handoffMessage(input: HandoffMessageInput, agentModel?: string | null): Promise<string | null>;
}

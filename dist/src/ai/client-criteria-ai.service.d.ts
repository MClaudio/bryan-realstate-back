import type { ConfigType } from '@nestjs/config';
import aiConfig from './ai.config';
export interface CriteriaAiInput {
    id: string;
    texto: string;
    reglas: unknown;
    dudas: string[];
}
export type CriteriaAiResult = {
    ok: true;
    items: Map<string, Record<string, unknown>>;
    calls: number;
} | {
    ok: false;
    detail: string;
};
export declare class ClientCriteriaAiService {
    private readonly config;
    private readonly logger;
    private client;
    private pausedUntil;
    private static readonly QUOTA_PAUSE_MS;
    constructor(config: ConfigType<typeof aiConfig>);
    isEnabled(): boolean;
    promptSignature(): string;
    extract(inputs: CriteriaAiInput[], context: {
        cities: string[];
        sectors: string[];
    }): Promise<CriteriaAiResult>;
    private getClient;
    private request;
    private describeError;
}

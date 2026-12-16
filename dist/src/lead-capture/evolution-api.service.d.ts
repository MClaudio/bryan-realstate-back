import { ConfigService } from '@nestjs/config';
export type EvolutionState = 'open' | 'connecting' | 'close' | 'not_found' | 'unknown';
export interface EvolutionConnectResult {
    state: EvolutionState;
    qr: string | null;
    pairingCode: string | null;
}
export declare class EvolutionApiService {
    private readonly config;
    private readonly logger;
    private readonly stateCache;
    constructor(config: ConfigService);
    get configured(): boolean;
    connectionState(instance: string): Promise<EvolutionState>;
    cachedConnectionState(instance: string): Promise<EvolutionState>;
    sendText(instance: string, phone: string, text: string): Promise<{
        ok: true;
    } | {
        ok: false;
        error: string;
    }>;
    connect(instance: string): Promise<EvolutionConnectResult>;
    logout(instance: string): Promise<{
        state: EvolutionState;
    }>;
    private stateAfterLogout;
    sleep(ms: number): Promise<void>;
    private baseUrl;
    private apiKey;
    private request;
}
export declare function parseState(data: Record<string, unknown> | null): EvolutionState;
export declare function evolutionMessage(data: Record<string, unknown> | null): string;

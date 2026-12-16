import type { ConfigType } from '@nestjs/config';
import aiConfig from './ai.config';
export declare class PropertyAlertMessageAiService {
    private readonly config;
    private readonly logger;
    private client;
    constructor(config: ConfigType<typeof aiConfig>);
    isEnabled(): boolean;
    generate(facts: Record<string, unknown>): Promise<string | null>;
}

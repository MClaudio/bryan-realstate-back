import { OpenAiUsageService } from './openai-usage.service';
export declare class AiController {
    private readonly usageService;
    constructor(usageService: OpenAiUsageService);
    usage(): Promise<import("./openai-usage.service").OpenAiUsageSummary>;
}

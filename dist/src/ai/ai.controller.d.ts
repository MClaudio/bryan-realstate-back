import { SaveBalanceDto } from './dto/save-balance.dto';
import { OpenAiUsageService } from './openai-usage.service';
export declare class AiController {
    private readonly usageService;
    constructor(usageService: OpenAiUsageService);
    usage(refresh?: string): Promise<import("./openai-usage.service").OpenAiUsageSummary>;
    saveBalance(req: {
        user: {
            userId: string;
        };
    }, dto: SaveBalanceDto): Promise<import("./openai-usage.service").OpenAiUsageSummary>;
}

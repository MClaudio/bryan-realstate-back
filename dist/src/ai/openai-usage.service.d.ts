export interface OpenAiUsageSummary {
    aiEnabled: boolean;
    billingAvailable: boolean;
    spentUsd: number | null;
    limitUsd: number | null;
    since: string;
    fetchedAt: string;
    error: string | null;
}
export declare class OpenAiUsageService {
    private readonly logger;
    private cache;
    getSummary(): Promise<OpenAiUsageSummary>;
    private buildSummary;
    private fetchCosts;
    private fetchSpendLimit;
}

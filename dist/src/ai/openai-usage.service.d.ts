import { PrismaService } from '../prisma/prisma.service';
export interface OpenAiBalance {
    estimatedUsd: number;
    recordedUsd: number;
    recordedAt: string;
    syncedAt: string;
    stale: boolean;
}
export interface OpenAiUsageSummary {
    aiEnabled: boolean;
    billingAvailable: boolean;
    spentUsd: number | null;
    limitUsd: number | null;
    since: string;
    fetchedAt: string;
    error: string | null;
    balance: OpenAiBalance | null;
}
export declare class OpenAiUsageService {
    private readonly prisma;
    private readonly logger;
    private cache;
    private generation;
    private lastMonth;
    private spendLimitUnavailable;
    constructor(prisma: PrismaService);
    getSummary(): Promise<OpenAiUsageSummary>;
    refresh(): Promise<OpenAiUsageSummary>;
    saveBalance(balanceUsd: number, userId: string | null): Promise<OpenAiUsageSummary>;
    private invalidate;
    private adminKey;
    private describe;
    private buildSummary;
    private buildBalance;
    private fetchCosts;
    private fetchSpendLimit;
}

import { FetchFn } from '../provider-http';
export declare const TIKTOK_DEFAULT_SCOPES = "user.info.basic,video.list,comment.list,comment.list.manage";
export interface TikTokTokens {
    accessToken: string;
    refreshToken: string;
    businessId: string | null;
    accessExpiresAt: Date;
    refreshExpiresAt: Date;
    scope: string | null;
}
export declare class TikTokApi {
    private readonly fetchFn;
    constructor(fetchFn: FetchFn);
    authorizeUrl(input: {
        clientKey: string;
        scopes?: string;
        redirectUri: string;
        state: string;
    }): string;
    exchangeCode(input: {
        clientKey: string;
        clientSecret: string;
        code: string;
        redirectUri: string;
    }): Promise<TikTokTokens>;
    refresh(input: {
        clientKey: string;
        clientSecret: string;
        refreshToken: string;
    }): Promise<TikTokTokens>;
}

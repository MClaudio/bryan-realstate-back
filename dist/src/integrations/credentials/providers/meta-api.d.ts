import { FetchFn } from '../provider-http';
export declare const META_SCOPES: string[];
export interface MetaPage {
    id: string;
    name: string;
    accessToken: string;
    igUserId: string | null;
    igUsername: string | null;
}
export interface MetaTokenInfo {
    isValid: boolean;
    type: string | null;
    expiresAt: Date | null;
    scopes: string[];
}
export declare class MetaApi {
    private readonly fetchFn;
    private readonly base;
    constructor(fetchFn: FetchFn, version?: string);
    dialogUrl(input: {
        appId: string;
        redirectUri: string;
        state: string;
        version?: string;
    }): string;
    exchangeCode(input: {
        appId: string;
        appSecret: string;
        redirectUri: string;
        code: string;
    }): Promise<string>;
    extendUserToken(input: {
        appId: string;
        appSecret: string;
        token: string;
    }): Promise<{
        token: string;
        expiresAt: Date | null;
    }>;
    page(pageId: string, userToken: string): Promise<MetaPage>;
    pages(userToken: string): Promise<MetaPage[]>;
    debugToken(input: {
        appId: string;
        appSecret: string;
        token: string;
    }): Promise<MetaTokenInfo>;
    subscribeApp(input: {
        appId: string;
        appSecret: string;
        object: 'page' | 'instagram';
        fields: string;
        callbackUrl: string;
        verifyToken: string;
    }): Promise<void>;
    subscribePage(pageId: string, pageToken: string, fields?: string): Promise<void>;
}
export declare function verifyMetaSignature(rawBody: Buffer, header: string | null | undefined, appSecret: string): boolean;

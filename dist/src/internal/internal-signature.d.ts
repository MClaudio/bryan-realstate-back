export declare const INTERNAL_AUDIENCE = "bryan-internal";
export declare const INTERNAL_ISSUER = "n8n";
export declare const MAX_TOKEN_LIFETIME_SECONDS = 300;
export interface InternalClaims {
    iss: string;
    aud: string;
    iat: number;
    exp: number;
    jti: string;
    m: string;
    p: string;
    bh: string;
}
export declare const sha256Hex: (data: Buffer | string) => string;
export declare const signInternalToken: (secret: string, method: string, path: string, rawBody: Buffer | string, opts?: {
    jti?: string;
    iat?: number;
    lifetime?: number;
}) => string;

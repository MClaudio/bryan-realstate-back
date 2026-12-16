export interface ConversationClaims {
    sub: 'conversation';
    lid: string;
    cid: string;
    iat: number;
    exp: number;
}
export declare const CONVERSATION_TOKEN_TTL_SECONDS: number;
export declare const conversationSecret: (baseSecret: string) => string;
export declare const signConversationToken: (baseSecret: string, leadId: string, conversationId: string) => string;
export declare const verifyConversationToken: (baseSecret: string, token: string) => ConversationClaims;

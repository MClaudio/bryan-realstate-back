export declare const PROVIDER_VALUES: readonly ["META", "TIKTOK", "WHATSAPP", "GOOGLE"];
export declare class UpdateCredentialSettingsDto {
    config?: Record<string, unknown>;
    secrets?: Record<string, unknown>;
}
export declare class OAuthCallbackDto {
    code: string;
    state: string;
}
export declare class MetaManualDto {
    userToken: string;
    pageId?: string;
}
export declare class MetaPageDto {
    pageId: string;
}
export declare class WhatsAppTokenDto {
    token: string;
    phoneNumberId?: string;
}
export declare class SubscribeWebhooksDto {
    callbackUrl: string;
}
export declare class InternalTokenDto {
    provider: (typeof PROVIDER_VALUES)[number];
    force?: boolean;
}
export declare class MetaWebhookVerifyDto {
    mode?: string;
    verifyToken?: string;
    challenge?: string;
}
export declare class MetaWebhookTestDto {
    object: string;
    field: string;
}
export declare class MetaVerifySignatureDto {
    rawBodyBase64: string;
    signature?: string;
}

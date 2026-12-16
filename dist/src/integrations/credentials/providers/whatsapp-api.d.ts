import { FetchFn } from '../provider-http';
export interface WhatsAppPhoneInfo {
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    qualityRating: string | null;
}
export declare function whatsappPhoneInfo(fetchFn: FetchFn, input: {
    phoneNumberId: string;
    token: string;
    version?: string;
}): Promise<WhatsAppPhoneInfo>;

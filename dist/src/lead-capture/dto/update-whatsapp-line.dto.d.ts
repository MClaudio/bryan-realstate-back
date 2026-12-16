import { BotMode } from '@prisma/client';
export declare class UpdateWhatsappLineDto {
    displayName?: string;
    phoneE164?: string | null;
    ownerUserId?: string | null;
    chatwootInboxId?: number | null;
    botMode?: BotMode;
    captureOutgoing?: boolean;
    isActive?: boolean;
}

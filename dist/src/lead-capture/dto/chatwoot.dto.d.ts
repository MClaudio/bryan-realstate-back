export interface ChatwootEventData {
    event: 'message_created' | 'conversation_status_changed' | 'conversation_updated';
    conversation: {
        id: number;
        inboxId: number;
        status: 'open' | 'pending' | 'resolved' | 'snoozed';
        labels?: string[];
        channelType?: string;
        assigneeName?: string | null;
    };
    contact?: {
        id: number;
        name?: string | null;
        phone?: string | null;
        email?: string | null;
        sourceId?: string | null;
        identifier?: string | null;
    };
    message?: {
        id: number;
        content?: string | null;
        messageType: 'incoming' | 'outgoing' | 'activity' | 'template';
        private?: boolean;
        senderType?: 'contact' | 'user' | 'agent_bot' | null;
        createdAt?: number | string;
        attachments?: {
            fileType?: string;
            dataUrl?: string;
        }[];
        transcription?: string | null;
        externalId?: string | null;
        referralSourceId?: string | null;
    };
}

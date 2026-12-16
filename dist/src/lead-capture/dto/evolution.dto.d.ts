export declare class EvolutionMessageDataDto {
    instance: string;
    messageId: string;
    remoteJid: string;
    phone?: string;
    fromMe: boolean;
    pushName?: string;
    timestamp: number;
    messageType: string;
    text?: string;
    quotedStanzaId?: string;
    quotedRemoteJid?: string;
    mediaType?: string;
    transcription?: string;
    import?: boolean;
}
export declare class InboundEvolutionDto {
    eventId: string;
    type: string;
    occurredAt?: string;
    data: EvolutionMessageDataDto;
}
export declare class OutboundEvolutionMessageDto {
    instance: string;
    messageId: string;
    phone: string;
    text?: string;
    senderType: 'BOT' | 'AGENT';
    sentAt?: string;
}
